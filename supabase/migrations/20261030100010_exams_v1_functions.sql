-- PPC Exams V1 Stage 1 — SECURITY DEFINER RPCs (forward-only).
-- search_path fixed to public, pg_temp. Identity always from auth.uid().
-- Students never receive answer keys through these functions.
-- Attempt writes (start/save/submit) and grading/finalize are RPC-only.

-- ---------------------------------------------------------------------------
-- Helpers (internal)
-- ---------------------------------------------------------------------------
create or replace function public.exam_window_opens_at(p_exam public.exams)
returns timestamptz
language sql
immutable
set search_path to public, pg_temp
as $$
  select case
    when p_exam.exam_date is not null and p_exam.start_time is not null then
      ((p_exam.exam_date + p_exam.start_time) at time zone 'UTC')
    else null
  end;
$$;

revoke all on function public.exam_window_opens_at(public.exams) from public;
grant execute on function public.exam_window_opens_at(public.exams) to authenticated, service_role;

create or replace function public.mark_exam_attempt_expired_if_needed(p_attempt_id uuid)
returns public.exam_attempts
language plpgsql
security definer
set search_path to public, pg_temp
as $$
declare
  v_row public.exam_attempts;
begin
  select * into v_row
  from public.exam_attempts a
  where a.id = p_attempt_id
  for update;

  if not found then
    raise exception 'exam attempt % not found', p_attempt_id;
  end if;

  if v_row.status = 'in_progress' and now() >= v_row.expires_at then
    update public.exam_attempts a
    set
      status = 'expired',
      submitted_at = coalesce(a.submitted_at, now())
    where a.id = p_attempt_id
    returning * into v_row;
  end if;

  return v_row;
end;
$$;

revoke all on function public.mark_exam_attempt_expired_if_needed(uuid) from public;
-- Not granted to authenticated; called only from other DEFINER RPCs.

create or replace function public.auto_grade_objective_answers(p_attempt_id uuid)
returns void
language plpgsql
security definer
set search_path to public, pg_temp
as $$
declare
  v_auto numeric := 0;
  r record;
  v_correct uuid;
  v_points numeric;
begin
  for r in
    select
      ans.id as answer_id,
      ans.selected_option_id,
      q.points,
      q.question_type,
      ak.correct_option_id
    from public.exam_answers ans
    join public.exam_questions q on q.id = ans.question_id
    left join public.exam_answer_keys ak on ak.question_id = q.id
    where ans.attempt_id = p_attempt_id
      and q.question_type in ('multiple_choice', 'true_false')
  loop
    v_points := 0;
    if r.correct_option_id is not null
       and r.selected_option_id is not null
       and r.selected_option_id = r.correct_option_id then
      v_points := r.points;
    end if;

    update public.exam_answers a
    set
      awarded_points = v_points,
      grading_status = 'auto_graded',
      graded_at = now(),
      graded_by = null
    where a.id = r.answer_id;

    v_auto := v_auto + v_points;
  end loop;

  update public.exam_attempts a
  set auto_score = v_auto
  where a.id = p_attempt_id;
end;
$$;

revoke all on function public.auto_grade_objective_answers(uuid) from public;

-- ---------------------------------------------------------------------------
-- start_or_resume_exam_attempt
-- ---------------------------------------------------------------------------
create or replace function public.start_or_resume_exam_attempt(
  p_exam_id uuid
)
returns public.exam_attempts
language plpgsql
security definer
set search_path to public, pg_temp
as $$
declare
  v_uid uuid := auth.uid();
  v_exam public.exams%rowtype;
  v_now timestamptz := now();
  v_opens_at timestamptz;
  v_row public.exam_attempts;
  v_duration integer;
begin
  if v_uid is null then
    raise exception 'not authenticated';
  end if;

  if not public.is_student() then
    raise exception 'only students can start or resume exam attempts';
  end if;

  -- Serialize concurrent starts for (exam, student)
  perform pg_advisory_xact_lock(
    hashtext(p_exam_id::text),
    hashtext(v_uid::text)
  );

  select * into v_exam
  from public.exams e
  where e.id = p_exam_id
  for share;

  if not found then
    raise exception 'exam % not found', p_exam_id;
  end if;

  if not public.student_enrolled_in_offering(v_exam.course_offering_id) then
    raise exception 'student is not enrolled in the exam offering';
  end if;

  -- Resume existing attempt if present
  select * into v_row
  from public.exam_attempts a
  where a.exam_id = p_exam_id
    and a.student_id = v_uid
  for update;

  if found then
    v_row := public.mark_exam_attempt_expired_if_needed(v_row.id);
    if v_row.status = 'in_progress' then
      return v_row;
    end if;
    raise exception
      'exam attempt for exam % is already % and cannot be restarted',
      p_exam_id, v_row.status;
  end if;

  -- New attempt: exam must be open
  if v_exam.status is distinct from 'open' then
    raise exception 'exam % is not open for attempts (status=%)',
      p_exam_id, v_exam.status;
  end if;

  v_opens_at := public.exam_window_opens_at(v_exam);
  if v_opens_at is not null and v_now < v_opens_at then
    raise exception 'exam % is not available until %', p_exam_id, v_opens_at;
  end if;

  v_duration := v_exam.duration_minutes;
  if v_duration is null or v_duration <= 0 then
    raise exception 'exam % requires a positive duration_minutes to start', p_exam_id;
  end if;

  -- Optional hard close: if exam_date+start_time+duration defines a window end
  if v_opens_at is not null
     and v_now > (v_opens_at + make_interval(mins => v_duration)) then
    raise exception 'exam % availability window has ended', p_exam_id;
  end if;

  insert into public.exam_attempts (
    exam_id,
    student_id,
    status,
    started_at,
    expires_at
  )
  values (
    p_exam_id,
    v_uid,
    'in_progress',
    v_now,
    v_now + make_interval(mins => v_duration)
  )
  returning * into v_row;

  return v_row;
exception
  when unique_violation then
    -- Concurrent insert lost the race — resume the winner
    select * into v_row
    from public.exam_attempts a
    where a.exam_id = p_exam_id
      and a.student_id = v_uid;
    if not found then
      raise;
    end if;
    v_row := public.mark_exam_attempt_expired_if_needed(v_row.id);
    if v_row.status = 'in_progress' then
      return v_row;
    end if;
    raise exception
      'exam attempt for exam % is already % and cannot be restarted',
      p_exam_id, v_row.status;
end;
$$;

comment on function public.start_or_resume_exam_attempt(uuid) is
  'Starts a single CBT attempt or resumes an in-progress attempt. Server sets started_at/expires_at. UNIQUE(exam_id,student_id) + advisory lock prevent duplicates.';

revoke all on function public.start_or_resume_exam_attempt(uuid) from public;
revoke all on function public.start_or_resume_exam_attempt(uuid) from anon;
grant execute on function public.start_or_resume_exam_attempt(uuid)
  to authenticated, service_role;

-- ---------------------------------------------------------------------------
-- save_exam_answer
-- ---------------------------------------------------------------------------
create or replace function public.save_exam_answer(
  p_attempt_id uuid,
  p_question_id uuid,
  p_selected_option_id uuid default null,
  p_text_response text default null
)
returns public.exam_answers
language plpgsql
security definer
set search_path to public, pg_temp
as $$
declare
  v_uid uuid := auth.uid();
  v_attempt public.exam_attempts;
  v_question public.exam_questions%rowtype;
  v_row public.exam_answers;
  v_text text := nullif(btrim(coalesce(p_text_response, '')), '');
begin
  if v_uid is null then
    raise exception 'not authenticated';
  end if;

  if not public.is_student() then
    raise exception 'only students can save exam answers';
  end if;

  v_attempt := public.mark_exam_attempt_expired_if_needed(p_attempt_id);

  if v_attempt.student_id is distinct from v_uid then
    raise exception 'not authorized to modify this attempt';
  end if;

  if v_attempt.status is distinct from 'in_progress' then
    raise exception 'attempt % is not writable (status=%)',
      p_attempt_id, v_attempt.status;
  end if;

  if now() >= v_attempt.expires_at then
    raise exception 'attempt % has expired', p_attempt_id;
  end if;

  select * into v_question
  from public.exam_questions q
  where q.id = p_question_id;

  if not found or v_question.exam_id is distinct from v_attempt.exam_id then
    raise exception 'question % is not part of this exam attempt', p_question_id;
  end if;

  if v_question.question_type in ('multiple_choice', 'true_false') then
    if p_selected_option_id is null then
      raise exception 'selected_option_id is required for %', v_question.question_type;
    end if;
    v_text := null;
  else
    if p_selected_option_id is not null then
      raise exception 'selected_option_id is not allowed for %', v_question.question_type;
    end if;
  end if;

  insert into public.exam_answers (
    attempt_id,
    question_id,
    selected_option_id,
    text_response,
    grading_status
  )
  values (
    p_attempt_id,
    p_question_id,
    p_selected_option_id,
    v_text,
    'pending'
  )
  on conflict (attempt_id, question_id) do update
    set
      selected_option_id = excluded.selected_option_id,
      text_response = excluded.text_response,
      -- Reset auto/manual marks if student changes answer while in progress
      awarded_points = null,
      grading_status = 'pending',
      feedback = null,
      graded_at = null,
      graded_by = null,
      updated_at = now()
  returning * into v_row;

  return v_row;
end;
$$;

comment on function public.save_exam_answer(uuid, uuid, uuid, text) is
  'Upserts a student answer for an in-progress, non-expired attempt owned by auth.uid().';

revoke all on function public.save_exam_answer(uuid, uuid, uuid, text) from public;
revoke all on function public.save_exam_answer(uuid, uuid, uuid, text) from anon;
grant execute on function public.save_exam_answer(uuid, uuid, uuid, text)
  to authenticated, service_role;

-- ---------------------------------------------------------------------------
-- submit_exam_attempt
-- ---------------------------------------------------------------------------
create or replace function public.submit_exam_attempt(
  p_attempt_id uuid
)
returns public.exam_attempts
language plpgsql
security definer
set search_path to public, pg_temp
as $$
declare
  v_uid uuid := auth.uid();
  v_attempt public.exam_attempts;
  v_row public.exam_attempts;
begin
  if v_uid is null then
    raise exception 'not authenticated';
  end if;

  if not public.is_student() then
    raise exception 'only students can submit exam attempts';
  end if;

  v_attempt := public.mark_exam_attempt_expired_if_needed(p_attempt_id);

  if v_attempt.student_id is distinct from v_uid then
    raise exception 'not authorized to submit this attempt';
  end if;

  if v_attempt.status = 'expired' then
    -- Auto-grade whatever was saved, leave status expired
    perform public.auto_grade_objective_answers(p_attempt_id);
    select * into v_row from public.exam_attempts where id = p_attempt_id;
    return v_row;
  end if;

  if v_attempt.status is distinct from 'in_progress' then
    raise exception 'attempt % cannot be submitted (status=%)',
      p_attempt_id, v_attempt.status;
  end if;

  if now() > v_attempt.expires_at then
    update public.exam_attempts
    set status = 'expired', submitted_at = now()
    where id = p_attempt_id;
    perform public.auto_grade_objective_answers(p_attempt_id);
    select * into v_row from public.exam_attempts where id = p_attempt_id;
    return v_row;
  end if;

  update public.exam_attempts
  set
    status = 'submitted',
    submitted_at = now()
  where id = p_attempt_id
    and status = 'in_progress'
  returning * into v_row;

  if not found then
    raise exception 'attempt % was not submitted (concurrent update)', p_attempt_id;
  end if;

  perform public.auto_grade_objective_answers(p_attempt_id);

  select * into v_row from public.exam_attempts where id = p_attempt_id;
  return v_row;
end;
$$;

comment on function public.submit_exam_attempt(uuid) is
  'Submits an in-progress attempt owned by the caller, then auto-grades MCQ/True-False answers. Expired attempts are marked expired and objective items still auto-graded.';

revoke all on function public.submit_exam_attempt(uuid) from public;
revoke all on function public.submit_exam_attempt(uuid) from anon;
grant execute on function public.submit_exam_attempt(uuid)
  to authenticated, service_role;

-- ---------------------------------------------------------------------------
-- grade_exam_answer (manual — short_answer / essay)
-- ---------------------------------------------------------------------------
create or replace function public.grade_exam_answer(
  p_answer_id uuid,
  p_awarded_points numeric,
  p_feedback text default null
)
returns public.exam_answers
language plpgsql
security definer
set search_path to public, pg_temp
as $$
declare
  v_uid uuid := auth.uid();
  v_answer public.exam_answers%rowtype;
  v_attempt public.exam_attempts%rowtype;
  v_exam public.exams%rowtype;
  v_question public.exam_questions%rowtype;
  v_row public.exam_answers;
  v_manual numeric;
begin
  if v_uid is null then
    raise exception 'not authenticated';
  end if;

  if public.is_student() and not public.is_admin() then
    raise exception 'students cannot grade exam answers';
  end if;

  if not (public.is_instructor() or public.is_admin()) then
    raise exception 'only instructors or admins can grade exam answers';
  end if;

  if p_awarded_points is null or p_awarded_points < 0 then
    raise exception 'awarded_points must be >= 0';
  end if;

  select * into v_answer from public.exam_answers where id = p_answer_id;
  if not found then
    raise exception 'exam answer % not found', p_answer_id;
  end if;

  select * into v_attempt from public.exam_attempts where id = v_answer.attempt_id;
  select * into v_exam from public.exams where id = v_attempt.exam_id;
  select * into v_question from public.exam_questions where id = v_answer.question_id;

  if not public.is_admin()
     and not public.instructor_can_manage_offering(v_exam.course_offering_id) then
    raise exception 'not authorized to grade this exam';
  end if;

  if v_attempt.status not in ('submitted', 'expired', 'graded') then
    raise exception 'attempt must be submitted or expired before manual grading';
  end if;

  if v_question.question_type not in ('short_answer', 'essay') then
    raise exception 'manual grading is only for short_answer and essay questions';
  end if;

  if p_awarded_points > v_question.points then
    raise exception 'awarded_points (%) exceeds question points (%)',
      p_awarded_points, v_question.points;
  end if;

  update public.exam_answers
  set
    awarded_points = p_awarded_points,
    grading_status = 'manually_graded',
    feedback = nullif(btrim(coalesce(p_feedback, '')), ''),
    graded_at = now(),
    graded_by = v_uid
  where id = p_answer_id
  returning * into v_row;

  select coalesce(sum(a.awarded_points), 0) into v_manual
  from public.exam_answers a
  join public.exam_questions q on q.id = a.question_id
  where a.attempt_id = v_attempt.id
    and q.question_type in ('short_answer', 'essay')
    and a.grading_status = 'manually_graded';

  update public.exam_attempts
  set manual_score = v_manual
  where id = v_attempt.id;

  return v_row;
end;
$$;

comment on function public.grade_exam_answer(uuid, numeric, text) is
  'Instructor/admin manual grading for short_answer/essay. Updates attempt.manual_score.';

revoke all on function public.grade_exam_answer(uuid, numeric, text) from public;
revoke all on function public.grade_exam_answer(uuid, numeric, text) from anon;
grant execute on function public.grade_exam_answer(uuid, numeric, text)
  to authenticated, service_role;

-- ---------------------------------------------------------------------------
-- finalize_exam_attempt — compute final_score + upsert exam_results
-- ---------------------------------------------------------------------------
create or replace function public.finalize_exam_attempt(
  p_attempt_id uuid,
  p_publish boolean default false
)
returns public.exam_attempts
language plpgsql
security definer
set search_path to public, pg_temp
as $$
declare
  v_uid uuid := auth.uid();
  v_attempt public.exam_attempts%rowtype;
  v_exam public.exams%rowtype;
  v_auto numeric;
  v_manual numeric;
  v_final numeric;
  v_pending integer;
  v_row public.exam_attempts;
  v_result_status text;
begin
  if v_uid is null then
    raise exception 'not authenticated';
  end if;

  if public.is_student() and not public.is_admin() then
    raise exception 'students cannot finalize exam attempts';
  end if;

  if not (public.is_instructor() or public.is_admin()) then
    raise exception 'only instructors or admins can finalize exam attempts';
  end if;

  select * into v_attempt from public.exam_attempts where id = p_attempt_id for update;
  if not found then
    raise exception 'exam attempt % not found', p_attempt_id;
  end if;

  select * into v_exam from public.exams where id = v_attempt.exam_id;

  if not public.is_admin()
     and not public.instructor_can_manage_offering(v_exam.course_offering_id) then
    raise exception 'not authorized to finalize this exam';
  end if;

  if v_attempt.status not in ('submitted', 'expired', 'graded') then
    raise exception 'attempt % is not ready to finalize (status=%)',
      p_attempt_id, v_attempt.status;
  end if;

  -- Ensure objective grading is present
  perform public.auto_grade_objective_answers(p_attempt_id);

  -- Every short_answer/essay question must have a manually_graded answer row.
  select count(*) into v_pending
  from public.exam_questions q
  where q.exam_id = v_exam.id
    and q.question_type in ('short_answer', 'essay')
    and not exists (
      select 1
      from public.exam_answers a
      where a.attempt_id = p_attempt_id
        and a.question_id = q.id
        and a.grading_status = 'manually_graded'
    );

  if v_pending > 0 then
    raise exception
      'cannot finalize attempt %: % short_answer/essay item(s) still need manual grading',
      p_attempt_id, v_pending;
  end if;

  select coalesce(auto_score, 0), coalesce(manual_score, 0)
  into v_auto, v_manual
  from public.exam_attempts
  where id = p_attempt_id;

  v_final := v_auto + v_manual;
  if v_final > v_exam.max_score then
    raise exception 'final_score (%) exceeds exam max_score (%)',
      v_final, v_exam.max_score;
  end if;

  update public.exam_attempts
  set
    final_score = v_final,
    status = 'graded'
  where id = p_attempt_id
  returning * into v_row;

  v_result_status := case when p_publish then 'published' else 'draft' end;

  insert into public.exam_results (
    exam_id,
    student_id,
    score,
    grade,
    remarks,
    status,
    published_at
  )
  values (
    v_exam.id,
    v_attempt.student_id,
    v_final,
    null,
    null,
    v_result_status,
    case when p_publish then now() else null end
  )
  on conflict (exam_id, student_id) do update
    set
      score = excluded.score,
      status = excluded.status,
      published_at = case
        when excluded.status = 'published' then coalesce(public.exam_results.published_at, now())
        else null
      end,
      updated_at = now();

  return v_row;
end;
$$;

comment on function public.finalize_exam_attempt(uuid, boolean) is
  'Requires all short_answer/essay items manually graded; sets final_score, status=graded, upserts exam_results (DEFINER path for instructor publish).';

revoke all on function public.finalize_exam_attempt(uuid, boolean) from public;
revoke all on function public.finalize_exam_attempt(uuid, boolean) from anon;
grant execute on function public.finalize_exam_attempt(uuid, boolean)
  to authenticated, service_role;
