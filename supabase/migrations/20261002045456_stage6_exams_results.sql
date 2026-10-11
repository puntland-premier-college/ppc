-- PPC Stage 6 — Exams & Results
-- Tables: exams, exam_results
-- Preserves Stages 1–5. No seed data. No RLS policies.
-- Reuses public.set_updated_at() from Stage 1.
--
-- Consistency strategy:
-- 1) Exams belong to course_offerings (not reusable courses).
-- 2) UNIQUE (exam_id, student_id) → one result row per student/exam.
-- 3) Trigger enforce_exam_result_enrollment_consistency() requires the student to
--    have a course_enrollment for the exam's course_offering with status in
--    ('enrolled', 'completed') — same gate as Stage 5 submissions.
-- 4) Trigger enforce_exam_result_score_max() ensures score <= exam.max_score
--    (cross-table; no denormalized max_score on exam_results).

-- ---------------------------------------------------------------------------
-- 1. exams
-- ---------------------------------------------------------------------------
create table public.exams (
  id uuid primary key default gen_random_uuid(),
  course_offering_id uuid not null
    references public.course_offerings (id) on delete restrict,
  title text not null,
  exam_type text not null
    check (exam_type in ('quiz', 'midterm', 'final', 'assessment')),
  exam_date date,
  start_time time,
  duration_minutes integer
    check (duration_minutes is null or duration_minutes > 0),
  max_score numeric not null default 100
    check (max_score > 0),
  instructions text,
  status text not null default 'draft'
    check (status in ('draft', 'scheduled', 'open', 'closed', 'published', 'cancelled')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index exams_course_offering_id_idx on public.exams (course_offering_id);
create index exams_exam_type_idx on public.exams (exam_type);
create index exams_exam_date_idx on public.exams (exam_date);
create index exams_status_idx on public.exams (status);

create trigger exams_set_updated_at
  before update on public.exams
  for each row
  execute function public.set_updated_at();

comment on table public.exams is 'Exams for a specific course offering; date/time/duration kept as separate fields.';

-- ---------------------------------------------------------------------------
-- 2. exam_results
-- ---------------------------------------------------------------------------
create table public.exam_results (
  id uuid primary key default gen_random_uuid(),
  exam_id uuid not null
    references public.exams (id) on delete restrict,
  student_id uuid not null
    references public.student_profiles (user_id) on delete restrict,
  score numeric not null
    check (score >= 0),
  grade text,
  remarks text,
  status text not null default 'draft'
    check (status in ('draft', 'published', 'withheld')),
  published_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (exam_id, student_id)
);

-- UNIQUE (exam_id, student_id) covers exam_id prefix lookups
create index exam_results_student_id_idx on public.exam_results (student_id);
create index exam_results_status_idx on public.exam_results (status);
create index exam_results_published_at_idx on public.exam_results (published_at);

create trigger exam_results_set_updated_at
  before update on public.exam_results
  for each row
  execute function public.set_updated_at();

comment on table public.exam_results is 'One result per student per exam; grade is free text (no grading-scale table yet).';
comment on column public.exam_results.grade is 'Optional letter/label grade; not auto-derived from score in this stage.';

-- ---------------------------------------------------------------------------
-- Student must be enrolled in the exam's course offering
-- ---------------------------------------------------------------------------
create or replace function public.enforce_exam_result_enrollment_consistency()
returns trigger
language plpgsql
as $$
declare
  v_course_offering_id uuid;
  v_has_enrollment boolean;
begin
  select e.course_offering_id
  into v_course_offering_id
  from public.exams e
  where e.id = new.exam_id;

  if not found then
    raise exception 'exam % not found', new.exam_id;
  end if;

  select exists (
    select 1
    from public.course_enrollments ce
    where ce.course_offering_id = v_course_offering_id
      and ce.status in ('enrolled', 'completed')
      and exists (
        select 1
        from public.enrollments en
        where en.id = ce.enrollment_id
          and en.student_id = new.student_id
      )
  )
  into v_has_enrollment;

  if not v_has_enrollment then
    raise exception
      'student % is not enrolled in course offering % for exam %',
      new.student_id, v_course_offering_id, new.exam_id;
  end if;

  return new;
end;
$$;

create trigger exam_results_enrollment_consistency
  before insert or update of exam_id, student_id
  on public.exam_results
  for each row
  execute function public.enforce_exam_result_enrollment_consistency();

-- ---------------------------------------------------------------------------
-- score must not exceed exam.max_score
-- ---------------------------------------------------------------------------
create or replace function public.enforce_exam_result_score_max()
returns trigger
language plpgsql
as $$
declare
  v_max_score numeric;
begin
  select e.max_score
  into v_max_score
  from public.exams e
  where e.id = new.exam_id;

  if not found then
    raise exception 'exam % not found', new.exam_id;
  end if;

  if new.score > v_max_score then
    raise exception
      'exam result score (%) exceeds exam max_score (%)',
      new.score, v_max_score;
  end if;

  return new;
end;
$$;

create trigger exam_results_score_max
  before insert or update of exam_id, score
  on public.exam_results
  for each row
  execute function public.enforce_exam_result_score_max();

-- ---------------------------------------------------------------------------
-- Lock-down (Stages 1–5 pattern: RLS on, no policies, revoke API grants)
-- ---------------------------------------------------------------------------
alter table public.exams enable row level security;
alter table public.exam_results enable row level security;

revoke all on table public.exams from anon, authenticated;
revoke all on table public.exam_results from anon, authenticated;
