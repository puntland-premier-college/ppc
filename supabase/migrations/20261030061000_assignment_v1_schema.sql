-- PPC Assignment V1 Stage 1 — schema foundations (forward-only).
-- Extends Stage 5 assignments/submissions. Does NOT rewrite applied migrations.
-- No Storage buckets. No seed data. No frontend.
--
-- Changes:
--   1) assignments: available_from, allow_late_submissions, max_attempts + checks
--   2) submissions: multi-attempt via attempt_number; replace unique (assignment, student)
--   3) assignment_attachments + submission_files (metadata only)
--   4) indexes for offering/status and latest-attempt access patterns
--   5) strengthen identity immutability to include attempt_number
--   6) grader cannot rewrite student content fields

-- ---------------------------------------------------------------------------
-- 1. assignments — new columns + constraints
-- ---------------------------------------------------------------------------
alter table public.assignments
  add column if not exists available_from timestamptz,
  add column if not exists allow_late_submissions boolean not null default false,
  add column if not exists max_attempts integer;

do $$
begin
  if not exists (
    select 1
    from pg_constraint
    where conname = 'assignments_max_attempts_positive'
      and conrelid = 'public.assignments'::regclass
  ) then
    alter table public.assignments
      add constraint assignments_max_attempts_positive
      check (max_attempts is null or max_attempts > 0);
  end if;

  if not exists (
    select 1
    from pg_constraint
    where conname = 'assignments_available_before_due'
      and conrelid = 'public.assignments'::regclass
  ) then
    alter table public.assignments
      add constraint assignments_available_before_due
      check (
        available_from is null
        or due_date is null
        or available_from <= due_date
      );
  end if;
end
$$;

comment on column public.assignments.available_from is
  'When set, submissions are rejected before this timestamp (server time).';
comment on column public.assignments.allow_late_submissions is
  'When false, submissions after due_date are rejected. When true, late status is set.';
comment on column public.assignments.max_attempts is
  'NULL = unlimited attempts. When set, must be > 0.';

create index if not exists assignments_course_offering_id_status_idx
  on public.assignments (course_offering_id, status);

-- due_date index already exists from Stage 5 (assignments_due_date_idx).

-- ---------------------------------------------------------------------------
-- 2. submissions — multi-attempt
-- ---------------------------------------------------------------------------
alter table public.submissions
  add column if not exists attempt_number integer;

-- Safe backfill for any existing rows (production currently empty; fixtures may exist locally).
update public.submissions
set attempt_number = 1
where attempt_number is null;

alter table public.submissions
  alter column attempt_number set default 1,
  alter column attempt_number set not null;

do $$
begin
  if exists (
    select 1
    from pg_constraint
    where conname = 'submissions_assignment_id_student_id_key'
      and conrelid = 'public.submissions'::regclass
  ) then
    alter table public.submissions
      drop constraint submissions_assignment_id_student_id_key;
  end if;

  if not exists (
    select 1
    from pg_constraint
    where conname = 'submissions_attempt_number_positive'
      and conrelid = 'public.submissions'::regclass
  ) then
    alter table public.submissions
      add constraint submissions_attempt_number_positive
      check (attempt_number > 0);
  end if;

  if not exists (
    select 1
    from pg_constraint
    where conname = 'submissions_assignment_student_attempt_key'
      and conrelid = 'public.submissions'::regclass
  ) then
    alter table public.submissions
      add constraint submissions_assignment_student_attempt_key
      unique (assignment_id, student_id, attempt_number);
  end if;
end
$$;

comment on table public.submissions is
  'One row per student attempt per assignment; grading fields apply to that attempt.';
comment on column public.submissions.attempt_number is
  '1-based attempt sequence per (assignment_id, student_id).';
comment on column public.submissions.file_url is
  'Legacy single-file URL retained for compatibility; prefer submission_files for multi-file.';

create index if not exists submissions_assignment_student_attempt_desc_idx
  on public.submissions (assignment_id, student_id, attempt_number desc);

create index if not exists submissions_student_id_submitted_at_desc_idx
  on public.submissions (student_id, submitted_at desc nulls last);

-- Identity immutability: also lock attempt_number for non-admins.
create or replace function public.enforce_submission_identity_immutable()
returns trigger
language plpgsql
as $$
begin
  if public.is_admin() then
    return new;
  end if;

  if new.student_id is distinct from old.student_id
     or new.assignment_id is distinct from old.assignment_id
     or new.attempt_number is distinct from old.attempt_number then
    raise exception
      'non-admin users cannot change submissions.student_id, assignment_id, or attempt_number';
  end if;

  return new;
end;
$$;

-- Instructors (graders) must not rewrite student-authored content / timestamps.
create or replace function public.enforce_submission_content_immutable_for_instructor()
returns trigger
language plpgsql
as $$
begin
  if public.is_admin() then
    return new;
  end if;

  if public.is_instructor()
     and (
       new.text_content is distinct from old.text_content
       or new.file_url is distinct from old.file_url
       or new.submitted_at is distinct from old.submitted_at
     ) then
    raise exception
      'instructors cannot modify submissions.text_content, file_url, or submitted_at';
  end if;

  return new;
end;
$$;

drop trigger if exists submissions_enforce_content_immutable_instructor on public.submissions;
create trigger submissions_enforce_content_immutable_instructor
  before update on public.submissions
  for each row
  execute function public.enforce_submission_content_immutable_for_instructor();

revoke all on function public.enforce_submission_content_immutable_for_instructor() from public;

-- Latest-attempt grading guard when score/feedback/graded_* are written.
create or replace function public.enforce_submission_grade_latest_attempt()
returns trigger
language plpgsql
as $$
declare
  v_latest integer;
  v_grading boolean;
begin
  v_grading :=
    (new.score is distinct from old.score)
    or (new.feedback is distinct from old.feedback)
    or (new.graded_at is distinct from old.graded_at)
    or (new.graded_by is distinct from old.graded_by)
    or (new.status = 'graded' and old.status is distinct from 'graded');

  if not v_grading then
    return new;
  end if;

  select max(s.attempt_number)
  into v_latest
  from public.submissions s
  where s.assignment_id = new.assignment_id
    and s.student_id = new.student_id;

  if v_latest is distinct from new.attempt_number then
    raise exception
      'only the latest attempt (%) can be graded; attempted attempt_number=%',
      v_latest, new.attempt_number;
  end if;

  return new;
end;
$$;

drop trigger if exists submissions_enforce_grade_latest_attempt on public.submissions;
create trigger submissions_enforce_grade_latest_attempt
  before update on public.submissions
  for each row
  execute function public.enforce_submission_grade_latest_attempt();

revoke all on function public.enforce_submission_grade_latest_attempt() from public;

-- ---------------------------------------------------------------------------
-- 3. assignment_attachments (metadata only)
-- ---------------------------------------------------------------------------
create table if not exists public.assignment_attachments (
  id uuid primary key default gen_random_uuid(),
  assignment_id uuid not null
    references public.assignments (id) on delete restrict,
  file_name text not null,
  storage_path text not null,
  file_type text not null,
  file_size bigint not null,
  uploaded_by uuid not null
    references public.instructor_profiles (user_id) on delete restrict,
  created_at timestamptz not null default now(),
  constraint assignment_attachments_file_size_positive check (file_size > 0),
  constraint assignment_attachments_storage_path_key unique (storage_path)
);

create index if not exists assignment_attachments_assignment_id_idx
  on public.assignment_attachments (assignment_id);

comment on table public.assignment_attachments is
  'Instructor-provided assignment file metadata. Binary objects live in Storage (later stage). ON DELETE RESTRICT matches assignments FK discipline.';

alter table public.assignment_attachments enable row level security;
revoke all on table public.assignment_attachments from anon, authenticated;

-- ---------------------------------------------------------------------------
-- 4. submission_files (metadata only)
-- ---------------------------------------------------------------------------
create table if not exists public.submission_files (
  id uuid primary key default gen_random_uuid(),
  submission_id uuid not null
    references public.submissions (id) on delete restrict,
  file_name text not null,
  storage_path text not null,
  file_type text not null,
  file_size bigint not null,
  created_at timestamptz not null default now(),
  constraint submission_files_file_size_positive check (file_size > 0),
  constraint submission_files_storage_path_key unique (storage_path)
);

create index if not exists submission_files_submission_id_idx
  on public.submission_files (submission_id);

comment on table public.submission_files is
  'Student submission file metadata. Access is always via parent submission ownership. ON DELETE RESTRICT matches Stage 5 deletion rules.';

alter table public.submission_files enable row level security;
revoke all on table public.submission_files from anon, authenticated;
