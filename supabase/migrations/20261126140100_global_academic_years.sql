-- PPC Phase 2 — Make academic_years GLOBAL (clean redesign).
-- Replaces the earlier additive global_academic_years approach.
-- Safe because Cloud application data was reset (0 academic rows).
-- NOT APPLIED: keep unapplied until explicit Cloud approval.
--
-- Final model:
--   academic_years     = shared college calendar (label, dates, status)
--   semesters          = belong to a global academic year (no program_id)
--   course_offerings   = explicit program_id + semester + course + instructor
--   enrollments        = program_id + optional academic_year_id/semester_id
--
-- Transaction safety:
--   Supabase applies each migration file inside a single transaction.
--   Do NOT nest BEGIN/COMMIT here (that can end the runner transaction early).
--   All statements below must succeed or the whole migration rolls back,
--   so enrollments never remain without an academic_year FK mid-apply.
--
-- Dependency order (critical):
--   1) Drop RLS policies that reference academic_years.program_id
--   2) Add course_offerings.program_id (nullable first)
--   3) Rewrite helpers to use co.program_id (no ay.program_id)
--   4) Drop academic_years.program_id + rebuild calendar constraints
--   5) Enforce offering.program_id NOT NULL + recreate SELECT policies

-- ---------------------------------------------------------------------------
-- 0. Drop policies that reference academic_years.program_id
-- ---------------------------------------------------------------------------
drop policy if exists academic_years_select_active_related
  on public.academic_years;

drop policy if exists semesters_select_active_related
  on public.semesters;

-- Admissions-era alternate names (rolled back on Cloud, but safe if present).
drop policy if exists academic_years_select_active_authenticated
  on public.academic_years;

drop policy if exists semesters_select_active_authenticated
  on public.semesters;

-- ---------------------------------------------------------------------------
-- 1. Add course_offerings.program_id before helpers depend on it
-- ---------------------------------------------------------------------------
alter table public.course_offerings
  add column program_id uuid
    references public.programs (id) on delete restrict;

create index course_offerings_program_id_idx
  on public.course_offerings (program_id);

comment on column public.course_offerings.program_id is
  'Program that owns this offering. Required because academic years are global.';

-- ---------------------------------------------------------------------------
-- 2. Rewrite offering visibility helper (uses co.program_id, not ay.program_id)
-- ---------------------------------------------------------------------------
create or replace function public.student_can_view_course_offering(p_offering_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.course_offerings co
    join public.semesters s on s.id = co.semester_id
    join public.academic_years ay on ay.id = s.academic_year_id
    join public.enrollments e
      on e.student_id = auth.uid()
     and e.program_id = co.program_id
     and e.status in ('pending', 'active', 'completed')
     and (
       (e.semester_id is not null and e.semester_id = co.semester_id)
       or (
         e.semester_id is null
         and e.academic_year_id is not null
         and e.academic_year_id = ay.id
       )
       or (e.academic_year_id is null and e.semester_id is null)
     )
    where co.id = p_offering_id
      and co.status in ('planned', 'active', 'completed')
  );
$$;

comment on function public.student_can_view_course_offering(uuid) is
  'True if the current student enrollment matches the offering program/year/semester path (uses course_offerings.program_id).';

-- ---------------------------------------------------------------------------
-- 3. Detach enrollment composite FK that required academic_years.program_id
-- ---------------------------------------------------------------------------
alter table public.enrollments
  drop constraint enrollments_academic_year_program_fkey;

alter table public.academic_years
  drop constraint academic_years_id_program_id_key;

-- ---------------------------------------------------------------------------
-- 4. Drop program-scoped uniqueness / FK / year_number
-- ---------------------------------------------------------------------------
alter table public.academic_years
  drop constraint academic_years_program_id_year_number_key;

alter table public.academic_years
  drop constraint academic_years_program_id_fkey;

alter table public.academic_years
  drop column program_id,
  drop column year_number;

-- ---------------------------------------------------------------------------
-- 5. Replace status domain: inactive/archived → upcoming/completed
-- ---------------------------------------------------------------------------
alter table public.academic_years
  drop constraint academic_years_status_check;

update public.academic_years
set status = case
  when status = 'active' then 'active'
  when status = 'archived' then 'completed'
  else 'upcoming'
end;

alter table public.academic_years
  add constraint academic_years_status_check
    check (status in ('upcoming', 'active', 'completed'));

alter table public.academic_years
  alter column status set default 'upcoming';

-- ---------------------------------------------------------------------------
-- 6. Calendar fields + uniqueness
-- ---------------------------------------------------------------------------
alter table public.academic_years
  add column start_date date,
  add column end_date date;

alter table public.academic_years
  add constraint academic_years_name_key unique (name);

alter table public.academic_years
  add constraint academic_years_name_nonempty
    check (char_length(trim(name)) >= 2);

alter table public.academic_years
  add constraint academic_years_date_order
    check (
      start_date is null
      or end_date is null
      or end_date >= start_date
    );

create unique index academic_years_one_active_ux
  on public.academic_years ((status))
  where status = 'active';

create index academic_years_status_idx on public.academic_years (status);

comment on table public.academic_years is
  'Global academic calendar shared across all programs. Not program-scoped.';
comment on column public.academic_years.name is
  'Calendar label (e.g. 2026-2027). Unique institution-wide.';
comment on column public.academic_years.start_date is
  'Optional until set by admin. Must be <= end_date when both set.';
comment on column public.academic_years.end_date is
  'Optional until set by admin. Must be >= start_date when both set.';
comment on column public.academic_years.status is
  'upcoming | active | completed. At most one active year at a time.';

-- ---------------------------------------------------------------------------
-- 7. Enrollments: simple FK to global academic year
-- ---------------------------------------------------------------------------
alter table public.enrollments
  add constraint enrollments_academic_year_id_fkey
    foreign key (academic_year_id)
    references public.academic_years (id)
    on delete restrict;

comment on column public.enrollments.academic_year_id is
  'Nullable for short courses; when set references the global academic year.';

-- ---------------------------------------------------------------------------
-- 8. Enforce course_offerings.program_id NOT NULL (table empty after reset)
-- ---------------------------------------------------------------------------
alter table public.course_offerings
  alter column program_id set not null;

-- ---------------------------------------------------------------------------
-- 9. Course enrollment consistency uses offerings.program_id
-- ---------------------------------------------------------------------------
create or replace function public.enforce_course_enrollment_consistency()
returns trigger
language plpgsql
as $$
declare
  v_program_id uuid;
  v_academic_year_id uuid;
  v_semester_id uuid;
  v_offering_program_id uuid;
  v_offering_year_id uuid;
  v_offering_semester_id uuid;
begin
  select e.program_id, e.academic_year_id, e.semester_id
  into v_program_id, v_academic_year_id, v_semester_id
  from public.enrollments e
  where e.id = new.enrollment_id;

  if not found then
    raise exception 'enrollment % not found', new.enrollment_id;
  end if;

  select co.program_id, s.academic_year_id, co.semester_id
  into v_offering_program_id, v_offering_year_id, v_offering_semester_id
  from public.course_offerings co
  join public.semesters s on s.id = co.semester_id
  where co.id = new.course_offering_id;

  if not found then
    raise exception 'course offering % not found or missing academic path', new.course_offering_id;
  end if;

  if v_offering_program_id is distinct from v_program_id then
    raise exception
      'course offering program (%) does not match enrollment program (%)',
      v_offering_program_id, v_program_id;
  end if;

  if v_semester_id is not null
     and v_offering_semester_id is distinct from v_semester_id then
    raise exception
      'course offering semester (%) does not match enrollment semester (%)',
      v_offering_semester_id, v_semester_id;
  end if;

  if v_academic_year_id is not null
     and v_semester_id is null
     and v_offering_year_id is distinct from v_academic_year_id then
    raise exception
      'course offering academic year (%) does not match enrollment academic year (%)',
      v_offering_year_id, v_academic_year_id;
  end if;

  return new;
end;
$$;

comment on function public.enforce_course_enrollment_consistency() is
  'Ensures course offering program/year/semester align with parent enrollment after global academic years.';

-- ---------------------------------------------------------------------------
-- 10. Recreate student/instructor SELECT policies (no academic_years.program_id)
-- ---------------------------------------------------------------------------
-- Active global calendar year only. Not USING (true).
create policy academic_years_select_active_related
  on public.academic_years
  for select
  to authenticated
  using (
    status = 'active'
    and (
      (
        public.is_student()
        and exists (
          select 1
          from public.enrollments e
          where e.student_id = auth.uid()
            and e.status in ('pending', 'active', 'completed')
            and (
              e.academic_year_id is null
              or e.academic_year_id = academic_years.id
            )
        )
      )
      or (
        public.is_instructor()
        and exists (
          select 1
          from public.course_offerings co
          join public.semesters s on s.id = co.semester_id
          where co.instructor_id = auth.uid()
            and s.academic_year_id = academic_years.id
        )
      )
    )
  );

-- Active semester under active global year, scoped to enrollments / assignments.
create policy semesters_select_active_related
  on public.semesters
  for select
  to authenticated
  using (
    status = 'active'
    and exists (
      select 1
      from public.academic_years ay
      where ay.id = semesters.academic_year_id
        and ay.status = 'active'
    )
    and (
      (
        public.is_student()
        and exists (
          select 1
          from public.enrollments e
          where e.student_id = auth.uid()
            and e.status in ('pending', 'active', 'completed')
            and (
              (e.semester_id is not null and e.semester_id = semesters.id)
              or (
                e.semester_id is null
                and e.academic_year_id is not null
                and e.academic_year_id = semesters.academic_year_id
              )
            )
        )
      )
      or (
        public.is_instructor()
        and exists (
          select 1
          from public.course_offerings co
          where co.semester_id = semesters.id
            and co.instructor_id = auth.uid()
        )
      )
    )
  );
