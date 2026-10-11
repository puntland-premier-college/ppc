-- PPC Stage 4 — Enrollment
-- Tables: enrollments, course_enrollments
-- Preserves Stages 1–3. No seed data. No RLS policies.
-- Reuses public.set_updated_at() from Stage 1.
--
-- Academic consistency strategy:
-- 1) Additive UNIQUE (id, program_id) on academic_years and
--    UNIQUE (id, academic_year_id) on semesters enable composite FKs
--    so enrollments cannot reference a year/semester from another program.
-- 2) MATCH SIMPLE + nullable year/semester support short courses
--    (both null) without requiring bachelor/diploma structure.
-- 3) CHECK ensures semester_id implies academic_year_id.
-- 4) Partial unique indexes prevent duplicate active/pending enrollments
--    per period model (semester-based, year-only, or short-course).
-- 5) Trigger enforce_course_enrollment_consistency() ensures a course
--    offering's program (and year/semester when set on the enrollment)
--    matches the parent enrollment — without denormalizing hierarchy
--    onto course_enrollments.

-- ---------------------------------------------------------------------------
-- Support composite FKs (additive; does not rewrite Stage 2 migrations)
-- ---------------------------------------------------------------------------
alter table public.academic_years
  add constraint academic_years_id_program_id_key unique (id, program_id);

alter table public.semesters
  add constraint semesters_id_academic_year_id_key unique (id, academic_year_id);

-- ---------------------------------------------------------------------------
-- 1. enrollments
-- ---------------------------------------------------------------------------
create table public.enrollments (
  id uuid primary key default gen_random_uuid(),
  student_id uuid not null
    references public.student_profiles (user_id) on delete restrict,
  program_id uuid not null
    references public.programs (id) on delete restrict,
  academic_year_id uuid,
  semester_id uuid,
  status text not null default 'active'
    check (status in ('pending', 'active', 'suspended', 'completed', 'withdrawn', 'cancelled')),
  enrollment_date date not null default current_date,
  completed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  -- Semester requires academic year (short course: both null)
  constraint enrollments_semester_requires_year check (
    semester_id is null or academic_year_id is not null
  ),
  -- Year must belong to the enrollment's program (skipped when year is null)
  constraint enrollments_academic_year_program_fkey
    foreign key (academic_year_id, program_id)
    references public.academic_years (id, program_id)
    on delete restrict,
  -- Semester must belong to the enrollment's academic year (skipped when semester is null)
  constraint enrollments_semester_year_fkey
    foreign key (semester_id, academic_year_id)
    references public.semesters (id, academic_year_id)
    on delete restrict
);

create index enrollments_student_id_idx on public.enrollments (student_id);
create index enrollments_program_id_idx on public.enrollments (program_id);
create index enrollments_academic_year_id_idx on public.enrollments (academic_year_id);
create index enrollments_semester_id_idx on public.enrollments (semester_id);
create index enrollments_status_idx on public.enrollments (status);
create index enrollments_enrollment_date_idx on public.enrollments (enrollment_date);

-- Active/pending uniqueness by enrollment shape
create unique index enrollments_active_semester_ux
  on public.enrollments (student_id, program_id, academic_year_id, semester_id)
  where status in ('pending', 'active')
    and academic_year_id is not null
    and semester_id is not null;

create unique index enrollments_active_year_ux
  on public.enrollments (student_id, program_id, academic_year_id)
  where status in ('pending', 'active')
    and academic_year_id is not null
    and semester_id is null;

create unique index enrollments_active_short_course_ux
  on public.enrollments (student_id, program_id)
  where status in ('pending', 'active')
    and academic_year_id is null
    and semester_id is null;

create trigger enrollments_set_updated_at
  before update on public.enrollments
  for each row
  execute function public.set_updated_at();

comment on table public.enrollments is 'Student program enrollment; year/semester optional for short courses.';
comment on column public.enrollments.academic_year_id is 'Nullable for short courses; when set must belong to program_id.';
comment on column public.enrollments.semester_id is 'Nullable for short courses; when set requires academic_year_id.';

-- ---------------------------------------------------------------------------
-- 2. course_enrollments
-- ---------------------------------------------------------------------------
create table public.course_enrollments (
  id uuid primary key default gen_random_uuid(),
  enrollment_id uuid not null
    references public.enrollments (id) on delete restrict,
  course_offering_id uuid not null
    references public.course_offerings (id) on delete restrict,
  status text not null default 'enrolled'
    check (status in ('enrolled', 'dropped', 'completed', 'failed', 'withdrawn')),
  enrolled_at timestamptz not null default now(),
  completed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (enrollment_id, course_offering_id)
);

-- UNIQUE (enrollment_id, course_offering_id) covers enrollment_id prefix lookups
create index course_enrollments_course_offering_id_idx
  on public.course_enrollments (course_offering_id);
create index course_enrollments_status_idx
  on public.course_enrollments (status);

create trigger course_enrollments_set_updated_at
  before update on public.course_enrollments
  for each row
  execute function public.set_updated_at();

comment on table public.course_enrollments is 'Student enrollment in a specific course offering under a program enrollment.';

-- ---------------------------------------------------------------------------
-- Cross-hierarchy consistency for course_enrollments (no denormalized columns)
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

  select ay.program_id, s.academic_year_id, co.semester_id
  into v_offering_program_id, v_offering_year_id, v_offering_semester_id
  from public.course_offerings co
  join public.semesters s on s.id = co.semester_id
  join public.academic_years ay on ay.id = s.academic_year_id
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

create trigger course_enrollments_consistency
  before insert or update of enrollment_id, course_offering_id
  on public.course_enrollments
  for each row
  execute function public.enforce_course_enrollment_consistency();

-- ---------------------------------------------------------------------------
-- Lock-down (Stages 1–3 pattern: RLS on, no policies, revoke API grants)
-- ---------------------------------------------------------------------------
alter table public.enrollments enable row level security;
alter table public.course_enrollments enable row level security;

revoke all on table public.enrollments from anon, authenticated;
revoke all on table public.course_enrollments from anon, authenticated;
