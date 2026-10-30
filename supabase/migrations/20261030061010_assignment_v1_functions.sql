-- PPC Assignment V1 Stage 1 — secure submission + grading RPCs (forward-only).
-- SECURITY DEFINER with explicit authz checks; fixed search_path; no anon EXECUTE.
-- Student identity and instructor identity are always derived from auth.uid().

-- ---------------------------------------------------------------------------
-- create_assignment_submission
-- ---------------------------------------------------------------------------
create or replace function public.create_assignment_submission(
  p_assignment_id uuid,
  p_text_content text default null,
  p_file_url text default null
)
returns public.submissions
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_assignment public.assignments%rowtype;
  v_now timestamptz := now();
  v_attempt integer;
  v_status text;
  v_has_text boolean;
  v_has_file boolean;
  v_row public.submissions;
begin
  if v_uid is null then
    raise exception 'not authenticated';
  end if;

  if not public.is_student() then
    raise exception 'only students can create assignment submissions';
  end if;

  -- Serialize attempts per (assignment, student).
  perform pg_advisory_xact_lock(
    hashtext(p_assignment_id::text),
    hashtext(v_uid::text)
  );

  select *
  into v_assignment
  from public.assignments a
  where a.id = p_assignment_id
  for share;

  if not found then
    raise exception 'assignment % not found', p_assignment_id;
  end if;

  if v_assignment.status is distinct from 'published' then
    raise exception 'assignment % is not open for submissions (status=%)',
      p_assignment_id, v_assignment.status;
  end if;

  if v_assignment.available_from is not null
     and v_now < v_assignment.available_from then
    raise exception 'assignment % is not available until %',
      p_assignment_id, v_assignment.available_from;
  end if;

  if not public.student_enrolled_in_offering(v_assignment.course_offering_id) then
    raise exception 'student is not enrolled in the assignment offering';
  end if;

  if v_assignment.due_date is not null and v_now > v_assignment.due_date then
    if not v_assignment.allow_late_submissions then
      raise exception 'assignment % due date has passed and late submissions are disabled',
        p_assignment_id;
    end if;
    v_status := 'late';
  else
    v_status := 'submitted';
  end if;

  select coalesce(max(s.attempt_number), 0)
  into v_attempt
  from public.submissions s
  where s.assignment_id = p_assignment_id
    and s.student_id = v_uid;

  if v_assignment.max_attempts is not null
     and v_attempt >= v_assignment.max_attempts then
    raise exception 'maximum attempts (%) reached for assignment %',
      v_assignment.max_attempts, p_assignment_id;
  end if;

  v_attempt := v_attempt + 1;

  v_has_text := p_text_content is not null and length(btrim(p_text_content)) > 0;
  v_has_file := p_file_url is not null and length(btrim(p_file_url)) > 0;

  if v_assignment.submission_type = 'text' and not v_has_text then
    raise exception 'text content is required for this assignment';
  end if;
  if v_assignment.submission_type = 'file' and not v_has_file then
    raise exception 'file_url is required for this assignment';
  end if;
  if v_assignment.submission_type = 'file_and_text'
     and not (v_has_text and v_has_file) then
    raise exception 'both text content and file_url are required for this assignment';
  end if;

  insert into public.submissions (
    assignment_id,
    student_id,
    attempt_number,
    text_content,
    file_url,
    status,
    submitted_at,
    score,
    feedback,
    graded_at,
    graded_by
  )
  values (
    p_assignment_id,
    v_uid,
    v_attempt,
    case when v_has_text then p_text_content else null end,
    case when v_has_file then p_file_url else null end,
    v_status,
    v_now,
    null,
    null,
    null,
    null
  )
  returning * into v_row;

  return v_row;
end;
$$;

comment on function public.create_assignment_submission(uuid, text, text) is
  'Atomically creates the next student submission attempt with enrollment/late/max_attempts checks.';

revoke all on function public.create_assignment_submission(uuid, text, text) from public;
revoke all on function public.create_assignment_submission(uuid, text, text) from anon;
grant execute on function public.create_assignment_submission(uuid, text, text)
  to authenticated, service_role;

-- ---------------------------------------------------------------------------
-- grade_assignment_submission
-- ---------------------------------------------------------------------------
create or replace function public.grade_assignment_submission(
  p_submission_id uuid,
  p_score numeric,
  p_feedback text default null
)
returns public.submissions
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_submission public.submissions%rowtype;
  v_assignment public.assignments%rowtype;
  v_latest integer;
  v_row public.submissions;
begin
  if v_uid is null then
    raise exception 'not authenticated';
  end if;

  if public.is_student() and not public.is_admin() then
    raise exception 'students cannot grade submissions';
  end if;

  if not (public.is_instructor() or public.is_admin()) then
    raise exception 'only instructors or admins can grade submissions';
  end if;

  select *
  into v_submission
  from public.submissions s
  where s.id = p_submission_id
  for update;

  if not found then
    raise exception 'submission % not found', p_submission_id;
  end if;

  select *
  into v_assignment
  from public.assignments a
  where a.id = v_submission.assignment_id
  for share;

  if not found then
    raise exception 'assignment % not found', v_submission.assignment_id;
  end if;

  if not public.is_admin() then
    if not public.instructor_can_manage_offering(v_assignment.course_offering_id) then
      raise exception 'instructor is not authorized to grade this offering';
    end if;
  end if;

  select max(s.attempt_number)
  into v_latest
  from public.submissions s
  where s.assignment_id = v_submission.assignment_id
    and s.student_id = v_submission.student_id;

  if v_latest is distinct from v_submission.attempt_number then
    raise exception
      'only the latest attempt (%) can be graded; submission attempt_number=%',
      v_latest, v_submission.attempt_number;
  end if;

  if p_score is null then
    raise exception 'score is required';
  end if;

  if p_score < 0 or p_score > v_assignment.max_score then
    raise exception 'score (%) must be between 0 and max_score (%)',
      p_score, v_assignment.max_score;
  end if;

  update public.submissions s
  set
    score = p_score,
    feedback = p_feedback,
    graded_by = v_uid,
    graded_at = now(),
    status = 'graded'
  where s.id = p_submission_id
  returning * into v_row;

  return v_row;
end;
$$;

comment on function public.grade_assignment_submission(uuid, numeric, text) is
  'Grades the latest submission attempt for an authorized instructor (or admin).';

revoke all on function public.grade_assignment_submission(uuid, numeric, text) from public;
revoke all on function public.grade_assignment_submission(uuid, numeric, text) from anon;
grant execute on function public.grade_assignment_submission(uuid, numeric, text)
  to authenticated, service_role;
