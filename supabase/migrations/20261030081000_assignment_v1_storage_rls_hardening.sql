-- PPC Assignment V1 Stage 2 corrective — Storage RLS hardening.
-- Forward-only. Does not rewrite 20261030080000_*.sql.
-- Does NOT create buckets or change privacy except reaffirming private.
--
-- 1) Safe UUID parse helper (malformed paths deny without raising)
-- 2) Attachment/submission SELECT require matching metadata.storage_path = name
-- 3) Submission path ownership: path submissionId + studentId match DB + auth.uid()

-- ---------------------------------------------------------------------------
-- Safe UUID helper
-- ---------------------------------------------------------------------------
create or replace function public.try_parse_uuid(p_value text)
returns uuid
language plpgsql
immutable
security invoker
set search_path to public, pg_temp
as $$
begin
  if p_value is null then
    return null;
  end if;

  -- RFC-4122 variant bits (version nibble 1-8, variant 8/9/a/b) — reject junk before cast.
  if p_value !~* '^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$' then
    return null;
  end if;

  return p_value::uuid;
exception
  when invalid_text_representation then
    return null;
end;
$$;

comment on function public.try_parse_uuid(text) is
  'Returns uuid when input matches a safe UUID pattern; otherwise null (no error).';

revoke all on function public.try_parse_uuid(text) from public;
revoke all on function public.try_parse_uuid(text) from anon;
grant execute on function public.try_parse_uuid(text) to authenticated, service_role;

-- ---------------------------------------------------------------------------
-- Attachment policies (safe UUID + metadata on SELECT)
-- ---------------------------------------------------------------------------

drop policy if exists asg_storage_attachments_insert_instructor on storage.objects;
create policy asg_storage_attachments_insert_instructor
  on storage.objects
  for insert
  to authenticated
  with check (
    bucket_id = 'ppc-storage'
    and (storage.foldername(name))[1] = 'assignments'
    and (storage.foldername(name))[2] = 'attachments'
    and public.is_instructor()
    and public.try_parse_uuid((storage.foldername(name))[3]) is not null
    and exists (
      select 1
      from public.assignments a
      where a.id = public.try_parse_uuid((storage.foldername(name))[3])
        and public.instructor_can_manage_offering(a.course_offering_id)
    )
  );

drop policy if exists asg_storage_attachments_select_instructor on storage.objects;
create policy asg_storage_attachments_select_instructor
  on storage.objects
  for select
  to authenticated
  using (
    bucket_id = 'ppc-storage'
    and (storage.foldername(name))[1] = 'assignments'
    and (storage.foldername(name))[2] = 'attachments'
    and public.is_instructor()
    and public.try_parse_uuid((storage.foldername(name))[3]) is not null
    and exists (
      select 1
      from public.assignment_attachments aa
      join public.assignments a on a.id = aa.assignment_id
      where aa.storage_path = name
        and a.id = public.try_parse_uuid((storage.foldername(name))[3])
        and public.instructor_can_manage_offering(a.course_offering_id)
    )
  );

drop policy if exists asg_storage_attachments_delete_instructor on storage.objects;
create policy asg_storage_attachments_delete_instructor
  on storage.objects
  for delete
  to authenticated
  using (
    bucket_id = 'ppc-storage'
    and (storage.foldername(name))[1] = 'assignments'
    and (storage.foldername(name))[2] = 'attachments'
    and public.is_instructor()
    and public.try_parse_uuid((storage.foldername(name))[3]) is not null
    and exists (
      select 1
      from public.assignments a
      where a.id = public.try_parse_uuid((storage.foldername(name))[3])
        and public.instructor_can_manage_offering(a.course_offering_id)
    )
  );

drop policy if exists asg_storage_attachments_select_student on storage.objects;
create policy asg_storage_attachments_select_student
  on storage.objects
  for select
  to authenticated
  using (
    bucket_id = 'ppc-storage'
    and (storage.foldername(name))[1] = 'assignments'
    and (storage.foldername(name))[2] = 'attachments'
    and public.is_student()
    and public.try_parse_uuid((storage.foldername(name))[3]) is not null
    and exists (
      select 1
      from public.assignment_attachments aa
      join public.assignments a on a.id = aa.assignment_id
      where aa.storage_path = name
        and a.id = public.try_parse_uuid((storage.foldername(name))[3])
        and a.status = 'published'
        and public.student_enrolled_in_offering(a.course_offering_id)
    )
  );

-- Admin attachment policies unchanged in intent (prefix + is_admin); keep private bucket.
drop policy if exists asg_storage_attachments_select_admin on storage.objects;
create policy asg_storage_attachments_select_admin
  on storage.objects
  for select
  to authenticated
  using (
    bucket_id = 'ppc-storage'
    and (storage.foldername(name))[1] = 'assignments'
    and (storage.foldername(name))[2] = 'attachments'
    and public.is_admin()
  );

drop policy if exists asg_storage_attachments_insert_admin on storage.objects;
create policy asg_storage_attachments_insert_admin
  on storage.objects
  for insert
  to authenticated
  with check (
    bucket_id = 'ppc-storage'
    and (storage.foldername(name))[1] = 'assignments'
    and (storage.foldername(name))[2] = 'attachments'
    and public.is_admin()
  );

drop policy if exists asg_storage_attachments_delete_admin on storage.objects;
create policy asg_storage_attachments_delete_admin
  on storage.objects
  for delete
  to authenticated
  using (
    bucket_id = 'ppc-storage'
    and (storage.foldername(name))[1] = 'assignments'
    and (storage.foldername(name))[2] = 'attachments'
    and public.is_admin()
  );

-- ---------------------------------------------------------------------------
-- Submission policies (safe UUID + path ownership + metadata on SELECT)
-- ---------------------------------------------------------------------------

drop policy if exists asg_storage_submissions_insert_student on storage.objects;
create policy asg_storage_submissions_insert_student
  on storage.objects
  for insert
  to authenticated
  with check (
    bucket_id = 'ppc-storage'
    and (storage.foldername(name))[1] = 'assignments'
    and (storage.foldername(name))[2] = 'submissions'
    and public.is_student()
    and public.try_parse_uuid((storage.foldername(name))[3]) is not null
    and public.try_parse_uuid((storage.foldername(name))[4]) is not null
    and public.try_parse_uuid((storage.foldername(name))[4]) = auth.uid()
    and exists (
      select 1
      from public.submissions s
      where s.id = public.try_parse_uuid((storage.foldername(name))[3])
        and s.student_id = public.try_parse_uuid((storage.foldername(name))[4])
        and s.student_id = auth.uid()
        and s.status in ('draft', 'submitted', 'late', 'missing')
    )
  );

drop policy if exists asg_storage_submissions_select_student on storage.objects;
create policy asg_storage_submissions_select_student
  on storage.objects
  for select
  to authenticated
  using (
    bucket_id = 'ppc-storage'
    and (storage.foldername(name))[1] = 'assignments'
    and (storage.foldername(name))[2] = 'submissions'
    and public.is_student()
    and public.try_parse_uuid((storage.foldername(name))[3]) is not null
    and public.try_parse_uuid((storage.foldername(name))[4]) is not null
    and public.try_parse_uuid((storage.foldername(name))[4]) = auth.uid()
    and exists (
      select 1
      from public.submission_files sf
      join public.submissions s on s.id = sf.submission_id
      where sf.storage_path = name
        and s.id = public.try_parse_uuid((storage.foldername(name))[3])
        and s.student_id = public.try_parse_uuid((storage.foldername(name))[4])
        and s.student_id = auth.uid()
    )
  );

drop policy if exists asg_storage_submissions_delete_student on storage.objects;
create policy asg_storage_submissions_delete_student
  on storage.objects
  for delete
  to authenticated
  using (
    bucket_id = 'ppc-storage'
    and (storage.foldername(name))[1] = 'assignments'
    and (storage.foldername(name))[2] = 'submissions'
    and public.is_student()
    and public.try_parse_uuid((storage.foldername(name))[3]) is not null
    and public.try_parse_uuid((storage.foldername(name))[4]) is not null
    and public.try_parse_uuid((storage.foldername(name))[4]) = auth.uid()
    and exists (
      select 1
      from public.submissions s
      where s.id = public.try_parse_uuid((storage.foldername(name))[3])
        and s.student_id = public.try_parse_uuid((storage.foldername(name))[4])
        and s.student_id = auth.uid()
        and s.status in ('draft', 'submitted', 'late', 'missing')
    )
  );

drop policy if exists asg_storage_submissions_select_instructor on storage.objects;
create policy asg_storage_submissions_select_instructor
  on storage.objects
  for select
  to authenticated
  using (
    bucket_id = 'ppc-storage'
    and (storage.foldername(name))[1] = 'assignments'
    and (storage.foldername(name))[2] = 'submissions'
    and public.is_instructor()
    and public.try_parse_uuid((storage.foldername(name))[3]) is not null
    and public.try_parse_uuid((storage.foldername(name))[4]) is not null
    and exists (
      select 1
      from public.submission_files sf
      join public.submissions s on s.id = sf.submission_id
      join public.assignments a on a.id = s.assignment_id
      where sf.storage_path = name
        and s.id = public.try_parse_uuid((storage.foldername(name))[3])
        and s.student_id = public.try_parse_uuid((storage.foldername(name))[4])
        and public.instructor_can_manage_offering(a.course_offering_id)
    )
  );

drop policy if exists asg_storage_submissions_select_admin on storage.objects;
create policy asg_storage_submissions_select_admin
  on storage.objects
  for select
  to authenticated
  using (
    bucket_id = 'ppc-storage'
    and (storage.foldername(name))[1] = 'assignments'
    and (storage.foldername(name))[2] = 'submissions'
    and public.is_admin()
  );

drop policy if exists asg_storage_submissions_insert_admin on storage.objects;
create policy asg_storage_submissions_insert_admin
  on storage.objects
  for insert
  to authenticated
  with check (
    bucket_id = 'ppc-storage'
    and (storage.foldername(name))[1] = 'assignments'
    and (storage.foldername(name))[2] = 'submissions'
    and public.is_admin()
  );

drop policy if exists asg_storage_submissions_delete_admin on storage.objects;
create policy asg_storage_submissions_delete_admin
  on storage.objects
  for delete
  to authenticated
  using (
    bucket_id = 'ppc-storage'
    and (storage.foldername(name))[1] = 'assignments'
    and (storage.foldername(name))[2] = 'submissions'
    and public.is_admin()
  );

-- Reaffirm private bucket; never set public = true.
update storage.buckets
set public = false
where id = 'ppc-storage'
  and public is distinct from false;
