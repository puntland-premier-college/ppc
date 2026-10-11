-- PPC Stage 5 — Assignments & Submissions
-- Tables: assignments, submissions
-- Preserves Stages 1–4. No seed data. No RLS policies.
-- Reuses public.set_updated_at() from Stage 1.
--
-- Consistency strategy:
-- 1) Assignments belong to course_offerings (not reusable courses).
-- 2) UNIQUE (assignment_id, student_id) → one submission row per student/assignment.
-- 3) Trigger enforce_submission_enrollment_consistency() requires the student to have
--    a course_enrollment for the assignment's course_offering with status in
--    ('enrolled', 'completed') — matching Stage 4 course_enrollments statuses.
-- 4) Trigger enforce_submission_score_max() ensures score <= assignment.max_score
--    when score is not null (cross-table; no denormalized max_score on submissions).
-- 5) CHECK requires file_url or text_content for submitted/graded/returned/late;
--    draft/missing may be empty.

-- ---------------------------------------------------------------------------
-- 1. assignments
-- ---------------------------------------------------------------------------
create table public.assignments (
  id uuid primary key default gen_random_uuid(),
  course_offering_id uuid not null
    references public.course_offerings (id) on delete restrict,
  title text not null,
  description text,
  due_date timestamptz,
  max_score numeric not null default 100
    check (max_score > 0),
  submission_type text not null default 'file'
    check (submission_type in ('file', 'text', 'file_and_text')),
  status text not null default 'draft'
    check (status in ('draft', 'published', 'closed', 'archived')),
  created_by uuid not null
    references public.instructor_profiles (user_id) on delete restrict,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index assignments_course_offering_id_idx on public.assignments (course_offering_id);
create index assignments_created_by_idx on public.assignments (created_by);
create index assignments_status_idx on public.assignments (status);
create index assignments_due_date_idx on public.assignments (due_date);

create trigger assignments_set_updated_at
  before update on public.assignments
  for each row
  execute function public.set_updated_at();

comment on table public.assignments is 'Assignments for a specific course offering (semester instance), not the reusable course.';

-- ---------------------------------------------------------------------------
-- 2. submissions
-- ---------------------------------------------------------------------------
create table public.submissions (
  id uuid primary key default gen_random_uuid(),
  assignment_id uuid not null
    references public.assignments (id) on delete restrict,
  student_id uuid not null
    references public.student_profiles (user_id) on delete restrict,
  submitted_at timestamptz,
  file_url text,
  text_content text,
  score numeric
    check (score is null or score >= 0),
  feedback text,
  status text not null default 'submitted'
    check (status in ('draft', 'submitted', 'graded', 'returned', 'late', 'missing')),
  graded_at timestamptz,
  graded_by uuid
    references public.instructor_profiles (user_id) on delete restrict,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (assignment_id, student_id),
  constraint submissions_content_when_submitted check (
    status in ('draft', 'missing')
    or (
      (file_url is not null and length(btrim(file_url)) > 0)
      or (text_content is not null and length(btrim(text_content)) > 0)
    )
  )
);

-- UNIQUE (assignment_id, student_id) covers assignment_id prefix lookups
create index submissions_student_id_idx on public.submissions (student_id);
create index submissions_graded_by_idx on public.submissions (graded_by);
create index submissions_status_idx on public.submissions (status);

create trigger submissions_set_updated_at
  before update on public.submissions
  for each row
  execute function public.set_updated_at();

comment on table public.submissions is 'One submission record per student per assignment; file_url is storage path only.';
comment on column public.submissions.file_url is 'Supabase Storage (or similar) URL — not binary data.';

-- ---------------------------------------------------------------------------
-- Student must be enrolled in the assignment's course offering
-- ---------------------------------------------------------------------------
create or replace function public.enforce_submission_enrollment_consistency()
returns trigger
language plpgsql
as $$
declare
  v_course_offering_id uuid;
  v_has_enrollment boolean;
begin
  select a.course_offering_id
  into v_course_offering_id
  from public.assignments a
  where a.id = new.assignment_id;

  if not found then
    raise exception 'assignment % not found', new.assignment_id;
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
      'student % is not enrolled in course offering % for assignment %',
      new.student_id, v_course_offering_id, new.assignment_id;
  end if;

  return new;
end;
$$;

create trigger submissions_enrollment_consistency
  before insert or update of assignment_id, student_id
  on public.submissions
  for each row
  execute function public.enforce_submission_enrollment_consistency();

-- ---------------------------------------------------------------------------
-- score must not exceed assignment.max_score
-- ---------------------------------------------------------------------------
create or replace function public.enforce_submission_score_max()
returns trigger
language plpgsql
as $$
declare
  v_max_score numeric;
begin
  if new.score is null then
    return new;
  end if;

  select a.max_score
  into v_max_score
  from public.assignments a
  where a.id = new.assignment_id;

  if not found then
    raise exception 'assignment % not found', new.assignment_id;
  end if;

  if new.score > v_max_score then
    raise exception
      'submission score (%) exceeds assignment max_score (%)',
      new.score, v_max_score;
  end if;

  return new;
end;
$$;

create trigger submissions_score_max
  before insert or update of assignment_id, score
  on public.submissions
  for each row
  execute function public.enforce_submission_score_max();

-- ---------------------------------------------------------------------------
-- Lock-down (Stages 1–4 pattern: RLS on, no policies, revoke API grants)
-- ---------------------------------------------------------------------------
alter table public.assignments enable row level security;
alter table public.submissions enable row level security;

revoke all on table public.assignments from anon, authenticated;
revoke all on table public.submissions from anon, authenticated;
