-- Assignments: two-way exchange between instructor and student.
--   1) submission_feedback_files — files the instructor sends back on a submission
--      (marked-up work, model answer, comments). Stored at
--      ppc-storage/assignments/feedback/{submissionId}/{uuid}-{name}.
--   2) return_assignment_submission — instructor sends the latest attempt back to the
--      student for changes (status 'returned', feedback required, no score).
--   3) create_assignment_submission — after a return the student may submit again even
--      if the attempt limit is used up or the due date has passed (marked late).

-- ---------------------------------------------------------------------------
-- 1. Feedback files
-- ---------------------------------------------------------------------------
create table if not exists public.submission_feedback_files (
  id uuid primary key default gen_random_uuid(),
  submission_id uuid not null references public.submissions (id) on delete restrict,
  file_name text not null,
  storage_path text not null,
  file_type text not null,
  file_size bigint not null,
  uploaded_by uuid not null default auth.uid() references public.profiles (id) on delete restrict,
  created_at timestamptz not null default now(),
  constraint submission_feedback_files_file_size_positive check (file_size > 0),
  constraint submission_feedback_files_storage_path_key unique (storage_path),
  constraint submission_feedback_files_path_shape check (
    storage_path like 'assignments/feedback/' || submission_id::text || '/%'
  )
);

create index if not exists submission_feedback_files_submission_id_idx
  on public.submission_feedback_files (submission_id);

comment on table public.submission_feedback_files is
  'Files an instructor returns to the student on a submission. Binary lives in ppc-storage.';

alter table public.submission_feedback_files enable row level security;
revoke all on table public.submission_feedback_files from anon, authenticated;
grant select, delete on table public.submission_feedback_files to authenticated;
grant insert (submission_id, file_name, storage_path, file_type, file_size)
  on table public.submission_feedback_files to authenticated;

drop policy if exists feedback_files_select_admin on public.submission_feedback_files;
create policy feedback_files_select_admin on public.submission_feedback_files
  for select to authenticated using (public.is_admin());

drop policy if exists feedback_files_select_instructor on public.submission_feedback_files;
create policy feedback_files_select_instructor on public.submission_feedback_files
  for select to authenticated using (
    public.is_instructor() and exists (
      select 1 from public.submissions s
      join public.assignments a on a.id = s.assignment_id
      where s.id = submission_feedback_files.submission_id
        and public.instructor_can_view_offering(a.course_offering_id)
    )
  );

drop policy if exists feedback_files_select_student on public.submission_feedback_files;
create policy feedback_files_select_student on public.submission_feedback_files
  for select to authenticated using (
    public.is_student() and exists (
      select 1 from public.submissions s
      where s.id = submission_feedback_files.submission_id
        and s.student_id = auth.uid()
    )
  );

drop policy if exists feedback_files_insert_instructor on public.submission_feedback_files;
create policy feedback_files_insert_instructor on public.submission_feedback_files
  for insert to authenticated with check (
    uploaded_by = auth.uid()
    and (
      public.is_admin()
      or (
        public.is_instructor() and exists (
          select 1 from public.submissions s
          join public.assignments a on a.id = s.assignment_id
          where s.id = submission_feedback_files.submission_id
            and public.instructor_can_manage_offering(a.course_offering_id)
        )
      )
    )
  );

drop policy if exists feedback_files_delete_instructor on public.submission_feedback_files;
create policy feedback_files_delete_instructor on public.submission_feedback_files
  for delete to authenticated using (
    public.is_admin()
    or (
      public.is_instructor() and exists (
        select 1 from public.submissions s
        join public.assignments a on a.id = s.assignment_id
        where s.id = submission_feedback_files.submission_id
          and public.instructor_can_manage_offering(a.course_offering_id)
      )
    )
  );

-- Storage objects under assignments/feedback/{submissionId}/...
drop policy if exists asg_storage_feedback_insert on storage.objects;
create policy asg_storage_feedback_insert on storage.objects
  for insert to authenticated with check (
    bucket_id = 'ppc-storage'
    and (storage.foldername(name))[1] = 'assignments'
    and (storage.foldername(name))[2] = 'feedback'
    and public.try_parse_uuid((storage.foldername(name))[3]) is not null
    and (
      public.is_admin()
      or (
        public.is_instructor() and exists (
          select 1 from public.submissions s
          join public.assignments a on a.id = s.assignment_id
          where s.id = public.try_parse_uuid((storage.foldername(name))[3])
            and public.instructor_can_manage_offering(a.course_offering_id)
        )
      )
    )
  );

drop policy if exists asg_storage_feedback_select on storage.objects;
create policy asg_storage_feedback_select on storage.objects
  for select to authenticated using (
    bucket_id = 'ppc-storage'
    and (storage.foldername(name))[1] = 'assignments'
    and (storage.foldername(name))[2] = 'feedback'
    and public.try_parse_uuid((storage.foldername(name))[3]) is not null
    and exists (
      select 1
      from public.submission_feedback_files f
      join public.submissions s on s.id = f.submission_id
      join public.assignments a on a.id = s.assignment_id
      where f.storage_path = objects.name
        and s.id = public.try_parse_uuid((storage.foldername(objects.name))[3])
        and (
          public.is_admin()
          or (public.is_instructor() and public.instructor_can_view_offering(a.course_offering_id))
          or (public.is_student() and s.student_id = auth.uid())
        )
    )
  );

drop policy if exists asg_storage_feedback_delete on storage.objects;
create policy asg_storage_feedback_delete on storage.objects
  for delete to authenticated using (
    bucket_id = 'ppc-storage'
    and (storage.foldername(name))[1] = 'assignments'
    and (storage.foldername(name))[2] = 'feedback'
    and public.try_parse_uuid((storage.foldername(name))[3]) is not null
    and (
      public.is_admin()
      or (
        public.is_instructor() and exists (
          select 1 from public.submissions s
          join public.assignments a on a.id = s.assignment_id
          where s.id = public.try_parse_uuid((storage.foldername(name))[3])
            and public.instructor_can_manage_offering(a.course_offering_id)
        )
      )
    )
  );

-- ---------------------------------------------------------------------------
-- 2. Return for changes
-- ---------------------------------------------------------------------------
create or replace function public.return_assignment_submission(
  p_submission_id uuid,
  p_feedback text
)
returns public.submissions
language plpgsql
security definer
set search_path = public, pg_temp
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
  if not public.is_instructor() then
    raise exception 'only instructors can return submissions';
  end if;
  if p_feedback is null or length(btrim(p_feedback)) = 0 then
    raise exception 'feedback is required when returning work';
  end if;

  select * into v_submission from public.submissions s where s.id = p_submission_id for update;
  if not found then
    raise exception 'submission % not found', p_submission_id;
  end if;

  select * into v_assignment from public.assignments a where a.id = v_submission.assignment_id for share;
  if not public.instructor_can_manage_offering(v_assignment.course_offering_id) then
    raise exception 'instructor is not authorized to return work for this offering';
  end if;

  select max(s.attempt_number) into v_latest
  from public.submissions s
  where s.assignment_id = v_submission.assignment_id and s.student_id = v_submission.student_id;
  if v_latest is distinct from v_submission.attempt_number then
    raise exception 'only the latest attempt can be returned';
  end if;

  update public.submissions s
     set status = 'returned',
         score = null,
         feedback = btrim(p_feedback),
         graded_by = v_uid,
         graded_at = now()
   where s.id = p_submission_id
  returning * into v_row;
  return v_row;
end;
$$;

comment on function public.return_assignment_submission(uuid, text) is
  'Instructor sends the latest attempt back to the student for changes (status returned, feedback required).';

revoke all on function public.return_assignment_submission(uuid, text) from public;
revoke all on function public.return_assignment_submission(uuid, text) from anon;
grant execute on function public.return_assignment_submission(uuid, text) to authenticated, service_role;

-- ---------------------------------------------------------------------------
-- 3. Resubmission after a return
-- ---------------------------------------------------------------------------
create or replace function public.create_assignment_submission(
  p_assignment_id uuid,
  p_text_content text default null,
  p_file_url text default null
)
returns public.submissions
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_uid uuid := auth.uid();
  v_assignment public.assignments%rowtype;
  v_now timestamptz := now();
  v_attempt integer;
  v_latest_status text;
  v_returned boolean;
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

  perform pg_advisory_xact_lock(hashtext(p_assignment_id::text), hashtext(v_uid::text));

  select * into v_assignment from public.assignments a where a.id = p_assignment_id for share;
  if not found then
    raise exception 'assignment % not found', p_assignment_id;
  end if;
  if v_assignment.status is distinct from 'published' then
    raise exception 'assignment % is not open for submissions (status=%)',
      p_assignment_id, v_assignment.status;
  end if;
  if v_assignment.available_from is not null and v_now < v_assignment.available_from then
    raise exception 'assignment % is not available until %',
      p_assignment_id, v_assignment.available_from;
  end if;
  if not public.student_enrolled_in_offering(v_assignment.course_offering_id) then
    raise exception 'student is not enrolled in the assignment offering';
  end if;

  select coalesce(max(s.attempt_number), 0) into v_attempt
  from public.submissions s
  where s.assignment_id = p_assignment_id and s.student_id = v_uid;

  select s.status into v_latest_status
  from public.submissions s
  where s.assignment_id = p_assignment_id and s.student_id = v_uid and s.attempt_number = v_attempt;
  v_returned := v_latest_status = 'returned';

  if v_assignment.due_date is not null and v_now > v_assignment.due_date then
    if not v_assignment.allow_late_submissions and not v_returned then
      raise exception 'assignment % due date has passed and late submissions are disabled',
        p_assignment_id;
    end if;
    v_status := 'late';
  else
    v_status := 'submitted';
  end if;

  if v_assignment.max_attempts is not null
     and v_attempt >= v_assignment.max_attempts
     and not v_returned then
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
  if v_assignment.submission_type = 'file_and_text' and not (v_has_text and v_has_file) then
    raise exception 'both text content and file_url are required for this assignment';
  end if;

  insert into public.submissions (
    assignment_id, student_id, attempt_number, text_content, file_url,
    status, submitted_at, score, feedback, graded_at, graded_by
  )
  values (
    p_assignment_id, v_uid, v_attempt,
    case when v_has_text then p_text_content else null end,
    case when v_has_file then p_file_url else null end,
    v_status, v_now, null, null, null, null
  )
  returning * into v_row;
  return v_row;
end;
$$;

comment on function public.create_assignment_submission(uuid, text, text) is
  'Creates the next student attempt (enrollment, availability, late and attempt checks). Work the instructor returned for changes may always be resubmitted.';

revoke all on function public.create_assignment_submission(uuid, text, text) from public;
revoke all on function public.create_assignment_submission(uuid, text, text) from anon;
grant execute on function public.create_assignment_submission(uuid, text, text) to authenticated, service_role;
