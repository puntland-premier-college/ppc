-- PPC Exams V1 Stage 1 — CBT schema (forward-only).
-- Preserves public.exams and public.exam_results (Stage 6) and their triggers.
-- Adds: exam_questions, exam_options, exam_answer_keys, exam_attempts, exam_answers.
-- Answer keys live in a separate table so students never receive SELECT grants/policies.
-- ONE attempt per (exam_id, student_id). No max_attempts column.

-- ---------------------------------------------------------------------------
-- 1. exam_questions
-- ---------------------------------------------------------------------------
create table public.exam_questions (
  id uuid primary key default gen_random_uuid(),
  exam_id uuid not null
    references public.exams (id) on delete restrict,
  question_type text not null
    check (question_type in (
      'multiple_choice',
      'true_false',
      'short_answer',
      'essay'
    )),
  prompt text not null,
  points numeric not null
    check (points > 0),
  sort_order integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint exam_questions_prompt_nonempty check (length(btrim(prompt)) > 0)
);

create index exam_questions_exam_id_sort_idx
  on public.exam_questions (exam_id, sort_order, id);

create trigger exam_questions_set_updated_at
  before update on public.exam_questions
  for each row
  execute function public.set_updated_at();

comment on table public.exam_questions is
  'CBT questions for an exam. Answer keys are stored in exam_answer_keys, not here.';

alter table public.exam_questions enable row level security;
revoke all on table public.exam_questions from anon, authenticated;

-- ---------------------------------------------------------------------------
-- 2. exam_options (MCQ / True-False choices; no is_correct flag)
-- ---------------------------------------------------------------------------
create table public.exam_options (
  id uuid primary key default gen_random_uuid(),
  question_id uuid not null
    references public.exam_questions (id) on delete restrict,
  label text not null,
  sort_order integer not null default 0,
  created_at timestamptz not null default now(),
  constraint exam_options_label_nonempty check (length(btrim(label)) > 0)
);

create index exam_options_question_id_sort_idx
  on public.exam_options (question_id, sort_order, id);

comment on table public.exam_options is
  'Selectable choices for multiple_choice and true_false questions. Correctness is only in exam_answer_keys.';

alter table public.exam_options enable row level security;
revoke all on table public.exam_options from anon, authenticated;

-- ---------------------------------------------------------------------------
-- 3. exam_answer_keys (instructor/admin only — never student SELECT)
-- ---------------------------------------------------------------------------
create table public.exam_answer_keys (
  question_id uuid primary key
    references public.exam_questions (id) on delete restrict,
  correct_option_id uuid
    references public.exam_options (id) on delete restrict,
  expected_answer text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create trigger exam_answer_keys_set_updated_at
  before update on public.exam_answer_keys
  for each row
  execute function public.set_updated_at();

comment on table public.exam_answer_keys is
  'Authoritative answer key. Students must never SELECT this table. MCQ/TF use correct_option_id; short_answer may store an instructor reference expected_answer (not auto-graded).';

alter table public.exam_answer_keys enable row level security;
revoke all on table public.exam_answer_keys from anon, authenticated;

-- correct_option must belong to the same question
create or replace function public.enforce_exam_answer_key_option_match()
returns trigger
language plpgsql
set search_path to public, pg_temp
as $$
declare
  v_option_question_id uuid;
  v_question_type text;
begin
  select q.question_type into v_question_type
  from public.exam_questions q
  where q.id = new.question_id;

  if not found then
    raise exception 'exam question % not found', new.question_id;
  end if;

  if v_question_type in ('multiple_choice', 'true_false') then
    if new.correct_option_id is null then
      raise exception 'correct_option_id is required for % questions', v_question_type;
    end if;
    select o.question_id into v_option_question_id
    from public.exam_options o
    where o.id = new.correct_option_id;
    if not found or v_option_question_id is distinct from new.question_id then
      raise exception 'correct_option_id must belong to question %', new.question_id;
    end if;
  else
    -- short_answer / essay: correct_option_id must be null
    if new.correct_option_id is not null then
      raise exception 'correct_option_id is not allowed for % questions', v_question_type;
    end if;
  end if;

  return new;
end;
$$;

create trigger exam_answer_keys_option_match
  before insert or update of question_id, correct_option_id
  on public.exam_answer_keys
  for each row
  execute function public.enforce_exam_answer_key_option_match();

revoke all on function public.enforce_exam_answer_key_option_match() from public;

-- ---------------------------------------------------------------------------
-- 4. exam_attempts — exactly one row per student per exam
-- ---------------------------------------------------------------------------
create table public.exam_attempts (
  id uuid primary key default gen_random_uuid(),
  exam_id uuid not null
    references public.exams (id) on delete restrict,
  student_id uuid not null
    references public.student_profiles (user_id) on delete restrict,
  status text not null default 'in_progress'
    check (status in ('in_progress', 'submitted', 'expired', 'graded')),
  started_at timestamptz not null default now(),
  expires_at timestamptz not null,
  submitted_at timestamptz,
  auto_score numeric
    check (auto_score is null or auto_score >= 0),
  manual_score numeric
    check (manual_score is null or manual_score >= 0),
  final_score numeric
    check (final_score is null or final_score >= 0),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint exam_attempts_exam_student_key unique (exam_id, student_id),
  constraint exam_attempts_expires_after_start check (expires_at > started_at),
  constraint exam_attempts_submitted_when_done check (
    (status = 'in_progress' and submitted_at is null)
    or (status in ('submitted', 'expired', 'graded'))
  )
);

create index exam_attempts_student_id_idx on public.exam_attempts (student_id);
create index exam_attempts_exam_id_status_idx on public.exam_attempts (exam_id, status);
create index exam_attempts_expires_at_idx on public.exam_attempts (expires_at);

create trigger exam_attempts_set_updated_at
  before update on public.exam_attempts
  for each row
  execute function public.set_updated_at();

comment on table public.exam_attempts is
  'Single CBT attempt per student per exam. Timing (started_at/expires_at) is server-authored. UNIQUE(exam_id, student_id) prevents duplicate attempts.';

alter table public.exam_attempts enable row level security;
revoke all on table public.exam_attempts from anon, authenticated;

-- Enrollment consistency for attempts (mirrors exam_results trigger)
create or replace function public.enforce_exam_attempt_enrollment_consistency()
returns trigger
language plpgsql
set search_path to public, pg_temp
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
    join public.enrollments en on en.id = ce.enrollment_id
    where ce.course_offering_id = v_course_offering_id
      and en.student_id = new.student_id
      and ce.status in ('enrolled', 'completed')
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

create trigger exam_attempts_enrollment_consistency
  before insert or update of exam_id, student_id
  on public.exam_attempts
  for each row
  execute function public.enforce_exam_attempt_enrollment_consistency();

revoke all on function public.enforce_exam_attempt_enrollment_consistency() from public;

-- ---------------------------------------------------------------------------
-- 5. exam_answers — one answer per question per attempt
-- ---------------------------------------------------------------------------
create table public.exam_answers (
  id uuid primary key default gen_random_uuid(),
  attempt_id uuid not null
    references public.exam_attempts (id) on delete restrict,
  question_id uuid not null
    references public.exam_questions (id) on delete restrict,
  selected_option_id uuid
    references public.exam_options (id) on delete restrict,
  text_response text,
  awarded_points numeric
    check (awarded_points is null or awarded_points >= 0),
  grading_status text not null default 'pending'
    check (grading_status in (
      'pending',
      'auto_graded',
      'manually_graded',
      'ungraded'
    )),
  feedback text,
  graded_at timestamptz,
  graded_by uuid
    references public.profiles (id) on delete restrict,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint exam_answers_attempt_question_key unique (attempt_id, question_id)
);

create index exam_answers_attempt_id_idx on public.exam_answers (attempt_id);
create index exam_answers_question_id_idx on public.exam_answers (question_id);
create index exam_answers_grading_status_idx on public.exam_answers (grading_status);

create trigger exam_answers_set_updated_at
  before update on public.exam_answers
  for each row
  execute function public.set_updated_at();

comment on table public.exam_answers is
  'Student response for one question within an attempt. UNIQUE(attempt_id, question_id). Student content writes only while attempt is in_progress (via RPC).';

alter table public.exam_answers enable row level security;
revoke all on table public.exam_answers from anon, authenticated;

-- Answer must reference a question on the same exam as the attempt;
-- selected_option (if set) must belong to that question; awarded_points <= question.points
create or replace function public.enforce_exam_answer_consistency()
returns trigger
language plpgsql
set search_path to public, pg_temp
as $$
declare
  v_attempt_exam_id uuid;
  v_question_exam_id uuid;
  v_question_type text;
  v_points numeric;
  v_option_question_id uuid;
begin
  select a.exam_id into v_attempt_exam_id
  from public.exam_attempts a
  where a.id = new.attempt_id;

  if not found then
    raise exception 'exam attempt % not found', new.attempt_id;
  end if;

  select q.exam_id, q.question_type, q.points
  into v_question_exam_id, v_question_type, v_points
  from public.exam_questions q
  where q.id = new.question_id;

  if not found then
    raise exception 'exam question % not found', new.question_id;
  end if;

  if v_question_exam_id is distinct from v_attempt_exam_id then
    raise exception 'question % does not belong to the attempt exam', new.question_id;
  end if;

  if new.awarded_points is not null and new.awarded_points > v_points then
    raise exception 'awarded_points (%) exceeds question points (%)',
      new.awarded_points, v_points;
  end if;

  if v_question_type in ('multiple_choice', 'true_false') then
    if new.selected_option_id is null and tg_op = 'INSERT'
       and new.text_response is not null and length(btrim(new.text_response)) > 0 then
      raise exception 'text_response is not allowed for % questions', v_question_type;
    end if;
    if new.selected_option_id is not null then
      select o.question_id into v_option_question_id
      from public.exam_options o
      where o.id = new.selected_option_id;
      if not found or v_option_question_id is distinct from new.question_id then
        raise exception 'selected_option_id must belong to question %', new.question_id;
      end if;
    end if;
  else
    if new.selected_option_id is not null then
      raise exception 'selected_option_id is not allowed for % questions', v_question_type;
    end if;
  end if;

  return new;
end;
$$;

create trigger exam_answers_consistency
  before insert or update of attempt_id, question_id, selected_option_id, awarded_points, text_response
  on public.exam_answers
  for each row
  execute function public.enforce_exam_answer_consistency();

revoke all on function public.enforce_exam_answer_consistency() from public;

-- ---------------------------------------------------------------------------
-- 6. Lock exam structure after any attempt exists
-- ---------------------------------------------------------------------------
create or replace function public.exam_has_attempts(p_exam_id uuid)
returns boolean
language sql
stable
security invoker
set search_path to public, pg_temp
as $$
  select exists (
    select 1 from public.exam_attempts a where a.exam_id = p_exam_id
  );
$$;

revoke all on function public.exam_has_attempts(uuid) from public;
grant execute on function public.exam_has_attempts(uuid) to authenticated, service_role;

create or replace function public.enforce_exam_structure_immutable_after_attempts()
returns trigger
language plpgsql
set search_path to public, pg_temp
as $$
declare
  v_exam_id uuid;
begin
  if tg_table_name = 'exam_questions' then
    v_exam_id := coalesce(new.exam_id, old.exam_id);
  elsif tg_table_name = 'exam_options' then
    select q.exam_id into v_exam_id
    from public.exam_questions q
    where q.id = coalesce(new.question_id, old.question_id);
  elsif tg_table_name = 'exam_answer_keys' then
    select q.exam_id into v_exam_id
    from public.exam_questions q
    where q.id = coalesce(new.question_id, old.question_id);
  else
    return coalesce(new, old);
  end if;

  if v_exam_id is not null and public.exam_has_attempts(v_exam_id) then
    raise exception
      'exam % structure cannot change after a student attempt exists',
      v_exam_id;
  end if;

  return coalesce(new, old);
end;
$$;

create trigger exam_questions_immutable_after_attempts
  before insert or update or delete on public.exam_questions
  for each row
  execute function public.enforce_exam_structure_immutable_after_attempts();

create trigger exam_options_immutable_after_attempts
  before insert or update or delete on public.exam_options
  for each row
  execute function public.enforce_exam_structure_immutable_after_attempts();

create trigger exam_answer_keys_immutable_after_attempts
  before insert or update or delete on public.exam_answer_keys
  for each row
  execute function public.enforce_exam_structure_immutable_after_attempts();

revoke all on function public.enforce_exam_structure_immutable_after_attempts() from public;

-- Prevent shrinking max_score below existing attempt final_score or changing
-- duration/date fields after attempts exist (core timing metadata).
create or replace function public.enforce_exam_meta_immutable_after_attempts()
returns trigger
language plpgsql
set search_path to public, pg_temp
as $$
begin
  if public.exam_has_attempts(old.id) then
    if new.duration_minutes is distinct from old.duration_minutes
       or new.exam_date is distinct from old.exam_date
       or new.start_time is distinct from old.start_time
       or new.course_offering_id is distinct from old.course_offering_id
       or new.max_score is distinct from old.max_score then
      raise exception
        'exam % timing/offering/max_score cannot change after a student attempt exists',
        old.id;
    end if;
  end if;
  return new;
end;
$$;

create trigger exams_meta_immutable_after_attempts
  before update of duration_minutes, exam_date, start_time, course_offering_id, max_score
  on public.exams
  for each row
  execute function public.enforce_exam_meta_immutable_after_attempts();

revoke all on function public.enforce_exam_meta_immutable_after_attempts() from public;
