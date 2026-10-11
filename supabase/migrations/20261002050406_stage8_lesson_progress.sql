-- PPC Stage 8 — Lesson Progress
-- Table: lesson_progress
-- Preserves Stages 1–7. No seed data. No RLS policies.
-- Reuses public.set_updated_at() from Stage 1.
--
-- Consistency strategy:
-- 1) UNIQUE (student_id, lesson_id) → one progress row per student/lesson.
-- 2) Status/percent CHECKs: not_started → 0; completed → 100; in_progress → 0–99.99.
-- 3) Trigger enforce_lesson_progress_enrollment_consistency() requires the student
--    to have a course_enrollment (status enrolled|completed) whose course_offering
--    points at the same course as lesson → course_module → course.
--    Lessons belong to reusable courses; offerings are delivery instances.

-- ---------------------------------------------------------------------------
-- 1. lesson_progress
-- ---------------------------------------------------------------------------
create table public.lesson_progress (
  id uuid primary key default gen_random_uuid(),
  student_id uuid not null
    references public.student_profiles (user_id) on delete restrict,
  lesson_id uuid not null
    references public.lessons (id) on delete restrict,
  status text not null default 'not_started'
    check (status in ('not_started', 'in_progress', 'completed')),
  progress_percent numeric not null default 0
    check (progress_percent >= 0 and progress_percent <= 100),
  started_at timestamptz,
  completed_at timestamptz,
  last_accessed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (student_id, lesson_id),
  constraint lesson_progress_status_percent_consistent check (
    (status = 'not_started' and progress_percent = 0)
    or (status = 'completed' and progress_percent = 100)
    or (status = 'in_progress' and progress_percent >= 0 and progress_percent < 100)
  )
);

-- UNIQUE (student_id, lesson_id) covers student_id as leading column
create index lesson_progress_lesson_id_idx on public.lesson_progress (lesson_id);
create index lesson_progress_status_idx on public.lesson_progress (status);

create trigger lesson_progress_set_updated_at
  before update on public.lesson_progress
  for each row
  execute function public.set_updated_at();

comment on table public.lesson_progress is 'Per-student lesson progress against reusable course lessons (not offerings).';
comment on column public.lesson_progress.progress_percent is '0–100; must be 0 for not_started, 100 for completed, <100 for in_progress.';

-- ---------------------------------------------------------------------------
-- Student must be enrolled in an offering of the lesson's course
-- ---------------------------------------------------------------------------
create or replace function public.enforce_lesson_progress_enrollment_consistency()
returns trigger
language plpgsql
as $$
declare
  v_course_id uuid;
  v_has_enrollment boolean;
begin
  select cm.course_id
  into v_course_id
  from public.lessons l
  join public.course_modules cm on cm.id = l.module_id
  where l.id = new.lesson_id;

  if not found then
    raise exception 'lesson % not found or missing module/course path', new.lesson_id;
  end if;

  select exists (
    select 1
    from public.course_enrollments ce
    join public.course_offerings co on co.id = ce.course_offering_id
    join public.enrollments e on e.id = ce.enrollment_id
    where e.student_id = new.student_id
      and co.course_id = v_course_id
      and ce.status in ('enrolled', 'completed')
  )
  into v_has_enrollment;

  if not v_has_enrollment then
    raise exception
      'student % is not enrolled in an offering of course % for lesson %',
      new.student_id, v_course_id, new.lesson_id;
  end if;

  return new;
end;
$$;

create trigger lesson_progress_enrollment_consistency
  before insert or update of student_id, lesson_id
  on public.lesson_progress
  for each row
  execute function public.enforce_lesson_progress_enrollment_consistency();

-- ---------------------------------------------------------------------------
-- Lock-down (Stages 1–7 pattern: RLS on, no policies, revoke API grants)
-- ---------------------------------------------------------------------------
alter table public.lesson_progress enable row level security;

revoke all on table public.lesson_progress from anon, authenticated;
