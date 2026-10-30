-- PPC Exams V1 — fixed shared closing time for CBT attempts (forward-only).
-- Does not edit 100000–100030. Replaces start_or_resume_exam_attempt only.
--
-- Official close: exam_open_at + duration_minutes (same for every student).
-- New attempt expires_at =
--   LEAST(started_at + duration_minutes, exam_open_at + duration_minutes)
-- which equals exam_open_at + duration for all valid starts (started >= open).
-- Resume returns the existing row unchanged (original expires_at preserved).
-- Starts at or after the official close are rejected.
-- Timezone semantics of exam_window_opens_at are intentionally unchanged here.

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
  v_closes_at timestamptz;
  v_expires_at timestamptz;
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

  -- Resume existing attempt if present (do not reset expires_at)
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

  if v_exam.exam_date is null or v_exam.start_time is null then
    raise exception
      'exam % is open but missing exam_date/start_time (scheduling rule violation)',
      p_exam_id;
  end if;

  v_opens_at := public.exam_window_opens_at(v_exam);
  if v_opens_at is null then
    raise exception 'exam % availability window could not be resolved', p_exam_id;
  end if;

  if v_now < v_opens_at then
    raise exception 'exam % is not available until %', p_exam_id, v_opens_at;
  end if;

  v_duration := v_exam.duration_minutes;
  if v_duration is null or v_duration <= 0 then
    raise exception 'exam % requires a positive duration_minutes to start', p_exam_id;
  end if;

  -- Shared official closing time for all students
  v_closes_at := v_opens_at + make_interval(mins => v_duration);

  -- Reject at or after the official close (no zero-length attempts)
  if v_now >= v_closes_at then
    raise exception 'exam % availability window has ended', p_exam_id;
  end if;

  -- Fixed close: late starters get only remaining time until v_closes_at
  v_expires_at := least(
    v_now + make_interval(mins => v_duration),
    v_closes_at
  );

  if v_expires_at <= v_now then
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
    v_expires_at
  )
  returning * into v_row;

  return v_row;
exception
  when unique_violation then
    -- Concurrent insert lost the race — resume the winner (original expiry kept)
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
  'Starts a single CBT attempt or resumes an in-progress attempt. expires_at is the shared official close (open_at + duration), capped via LEAST with started_at + duration. Resume preserves the original expires_at. UNIQUE(exam_id,student_id) + advisory lock prevent duplicates.';

revoke all on function public.start_or_resume_exam_attempt(uuid) from public;
revoke all on function public.start_or_resume_exam_attempt(uuid) from anon;
grant execute on function public.start_or_resume_exam_attempt(uuid)
  to authenticated, service_role;
