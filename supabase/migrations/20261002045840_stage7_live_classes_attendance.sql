-- PPC Stage 7 — Live Classes & Attendance
-- Tables: live_classes, attendance_records
-- Preserves Stages 1–6. No seed data. No RLS policies.
-- Reuses public.set_updated_at() from Stage 1.
--
-- Consistency strategy:
-- 1) Live classes belong to course_offerings; meet_url is optional (no Meet API).
-- 2) Trigger enforce_live_class_instructor_consistency() requires
--    live_classes.instructor_id = course_offerings.instructor_id.
-- 3) UNIQUE (live_class_id, student_id) → one attendance row per student/class.
-- 4) Trigger enforce_attendance_enrollment_consistency() requires the student to
--    have a course_enrollment for the live class's course_offering with status in
--    ('enrolled', 'completed') — same gate as Stages 5–6.

-- ---------------------------------------------------------------------------
-- 1. live_classes
-- ---------------------------------------------------------------------------
create table public.live_classes (
  id uuid primary key default gen_random_uuid(),
  course_offering_id uuid not null
    references public.course_offerings (id) on delete restrict,
  instructor_id uuid not null
    references public.instructor_profiles (user_id) on delete restrict,
  title text not null,
  scheduled_date date not null,
  start_time time not null,
  end_time time,
  meet_url text,
  status text not null default 'scheduled'
    check (status in ('scheduled', 'live', 'completed', 'cancelled')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint live_classes_end_after_start check (
    end_time is null or end_time > start_time
  )
);

create index live_classes_instructor_id_idx on public.live_classes (instructor_id);
create index live_classes_scheduled_date_idx on public.live_classes (scheduled_date);
create index live_classes_status_idx on public.live_classes (status);
-- Composite covers course_offering_id prefix + calendar lookups by offering/date
create index live_classes_offering_date_idx
  on public.live_classes (course_offering_id, scheduled_date);

create trigger live_classes_set_updated_at
  before update on public.live_classes
  for each row
  execute function public.set_updated_at();

comment on table public.live_classes is 'Scheduled live/virtual class for a course offering; meet_url optional (no Meet integration).';
comment on column public.live_classes.meet_url is 'Meeting URL (e.g. Google Meet); provider validation is application-level.';

-- Instructor must match the course offering's instructor
create or replace function public.enforce_live_class_instructor_consistency()
returns trigger
language plpgsql
as $$
declare
  v_offering_instructor_id uuid;
begin
  select co.instructor_id
  into v_offering_instructor_id
  from public.course_offerings co
  where co.id = new.course_offering_id;

  if not found then
    raise exception 'course offering % not found', new.course_offering_id;
  end if;

  if new.instructor_id is distinct from v_offering_instructor_id then
    raise exception
      'live class instructor (%) does not match course offering instructor (%)',
      new.instructor_id, v_offering_instructor_id;
  end if;

  return new;
end;
$$;

create trigger live_classes_instructor_consistency
  before insert or update of course_offering_id, instructor_id
  on public.live_classes
  for each row
  execute function public.enforce_live_class_instructor_consistency();

-- ---------------------------------------------------------------------------
-- 2. attendance_records
-- ---------------------------------------------------------------------------
create table public.attendance_records (
  id uuid primary key default gen_random_uuid(),
  live_class_id uuid not null
    references public.live_classes (id) on delete restrict,
  student_id uuid not null
    references public.student_profiles (user_id) on delete restrict,
  status text not null default 'present'
    check (status in ('present', 'absent', 'late', 'excused')),
  joined_at timestamptz,
  left_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (live_class_id, student_id),
  constraint attendance_left_after_joined check (
    left_at is null or joined_at is null or left_at >= joined_at
  )
);

-- UNIQUE (live_class_id, student_id) covers live_class_id prefix lookups
create index attendance_records_student_id_idx on public.attendance_records (student_id);
create index attendance_records_status_idx on public.attendance_records (status);

create trigger attendance_records_set_updated_at
  before update on public.attendance_records
  for each row
  execute function public.set_updated_at();

comment on table public.attendance_records is 'One attendance record per student per live class; no multi-session model yet.';

-- Student must be enrolled in the live class's course offering
create or replace function public.enforce_attendance_enrollment_consistency()
returns trigger
language plpgsql
as $$
declare
  v_course_offering_id uuid;
  v_has_enrollment boolean;
begin
  select lc.course_offering_id
  into v_course_offering_id
  from public.live_classes lc
  where lc.id = new.live_class_id;

  if not found then
    raise exception 'live class % not found', new.live_class_id;
  end if;

  select exists (
    select 1
    from public.course_enrollments ce
    where ce.course_offering_id = v_course_offering_id
      and ce.status in ('enrolled', 'completed')
      and exists (
        select 1
        from public.enrollments e
        where e.id = ce.enrollment_id
          and e.student_id = new.student_id
      )
  )
  into v_has_enrollment;

  if not v_has_enrollment then
    raise exception
      'student % is not enrolled in course offering % for live class %',
      new.student_id, v_course_offering_id, new.live_class_id;
  end if;

  return new;
end;
$$;

create trigger attendance_enrollment_consistency
  before insert or update of live_class_id, student_id
  on public.attendance_records
  for each row
  execute function public.enforce_attendance_enrollment_consistency();

-- ---------------------------------------------------------------------------
-- Lock-down (Stages 1–6 pattern: RLS on, no policies, revoke API grants)
-- ---------------------------------------------------------------------------
alter table public.live_classes enable row level security;
alter table public.attendance_records enable row level security;

revoke all on table public.live_classes from anon, authenticated;
revoke all on table public.attendance_records from anon, authenticated;
