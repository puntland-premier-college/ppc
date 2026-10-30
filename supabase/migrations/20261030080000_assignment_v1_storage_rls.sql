-- PPC Assignment V1 Stage 2 — Storage RLS + submission_files manage alignment.
-- Forward-only. Reuses private bucket ppc-storage and assignments/ path prefix.
-- Does NOT create buckets, change bucket public flag, or rewrite historical migrations.
--
-- A) Align submission_files instructor SELECT to instructor_can_manage_offering
-- B) storage.objects policies for:
--      assignments/attachments/{assignmentId}/{uuid}-{safeFilename}
--      assignments/submissions/{submissionId}/{studentId}/{uuid}-{safeFilename}

-- ---------------------------------------------------------------------------
-- A. Metadata: submission_files instructor SELECT → manage (not view)
-- ---------------------------------------------------------------------------
drop policy if exists submission_files_select_assigned_instructor
  on public.submission_files;

create policy submission_files_select_assigned_instructor
  on public.submission_files
  for select
  to authenticated
  using (
    public.is_instructor()
    and exists (
      select 1
      from public.submissions s
      join public.assignments a on a.id = s.assignment_id
      where s.id = submission_files.submission_id
        and public.instructor_can_manage_offering(a.course_offering_id)
    )
  );

-- ---------------------------------------------------------------------------
-- B. storage.objects — assignment attachments under ppc-storage
-- ---------------------------------------------------------------------------

-- Instructor INSERT attachments for managed offerings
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
    and exists (
      select 1
      from public.assignments a
      where a.id = ((storage.foldername(name))[3])::uuid
        and public.instructor_can_manage_offering(a.course_offering_id)
    )
  );

-- Instructor SELECT attachments for managed offerings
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
    and exists (
      select 1
      from public.assignments a
      where a.id = ((storage.foldername(name))[3])::uuid
        and public.instructor_can_manage_offering(a.course_offering_id)
    )
  );

-- Instructor DELETE attachments for managed offerings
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
    and exists (
      select 1
      from public.assignments a
      where a.id = ((storage.foldername(name))[3])::uuid
        and public.instructor_can_manage_offering(a.course_offering_id)
    )
  );

-- Student SELECT published assignment attachments when enrolled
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
    and exists (
      select 1
      from public.assignments a
      where a.id = ((storage.foldername(name))[3])::uuid
        and a.status = 'published'
        and public.student_enrolled_in_offering(a.course_offering_id)
    )
  );

-- Admin SELECT/INSERT/DELETE for attachments (authenticated admin)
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
-- B. storage.objects — submission files under ppc-storage
-- ---------------------------------------------------------------------------

-- Student INSERT own submission files (path studentId must match auth.uid())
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
    and ((storage.foldername(name))[4])::uuid = auth.uid()
    and exists (
      select 1
      from public.submissions s
      where s.id = ((storage.foldername(name))[3])::uuid
        and s.student_id = auth.uid()
        and s.status in ('draft', 'submitted', 'late', 'missing')
    )
  );

-- Student SELECT own submission files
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
    and exists (
      select 1
      from public.submissions s
      where s.id = ((storage.foldername(name))[3])::uuid
        and s.student_id = auth.uid()
    )
  );

-- Student DELETE own files while submission is still editable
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
    and ((storage.foldername(name))[4])::uuid = auth.uid()
    and exists (
      select 1
      from public.submissions s
      where s.id = ((storage.foldername(name))[3])::uuid
        and s.student_id = auth.uid()
        and s.status in ('draft', 'submitted', 'late', 'missing')
    )
  );

-- Instructor SELECT submission files for managed offerings only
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
    and exists (
      select 1
      from public.submissions s
      join public.assignments a on a.id = s.assignment_id
      where s.id = ((storage.foldername(name))[3])::uuid
        and public.instructor_can_manage_offering(a.course_offering_id)
    )
  );

-- Admin SELECT/INSERT/DELETE for submission objects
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

-- Preserve private bucket (no-op if already false; never set public = true).
update storage.buckets
set public = false
where id = 'ppc-storage'
  and public is distinct from false;
