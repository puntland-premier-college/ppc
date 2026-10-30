-- PPC Assignment V1 Stage 1 — RLS tightening + authenticated GRANTs (forward-only).
-- Policies from Phase 3 remain the base; this migration replaces specific policies
-- and adds policies for assignment_attachments / submission_files.
-- GRANTs mirror exams/learning pattern: privilege + RLS together.

-- ===========================================================================
-- assignments — tighten student visibility (published only; already true)
-- Keep Phase 3 instructor/admin policies.
-- ===========================================================================
-- No change needed to assignments_select_enrolled_student (already status=published).

-- ===========================================================================
-- submissions — require published assignment on student insert/update
-- ===========================================================================
drop policy if exists submissions_insert_own_enrolled on public.submissions;
create policy submissions_insert_own_enrolled
  on public.submissions
  for insert
  to authenticated
  with check (
    public.is_student()
    and student_id = auth.uid()
    and exists (
      select 1
      from public.assignments a
      where a.id = submissions.assignment_id
        and a.status = 'published'
        and public.student_enrolled_in_offering(a.course_offering_id)
    )
    and score is null
    and feedback is null
    and graded_by is null
    and graded_at is null
    and status in ('draft', 'submitted', 'late', 'missing')
  );

drop policy if exists submissions_update_own on public.submissions;
create policy submissions_update_own
  on public.submissions
  for update
  to authenticated
  using (
    public.is_student()
    and student_id = auth.uid()
    and status in ('draft', 'submitted', 'late', 'missing')
  )
  with check (
    public.is_student()
    and student_id = auth.uid()
    and status in ('draft', 'submitted', 'late', 'missing')
    and exists (
      select 1
      from public.assignments a
      where a.id = submissions.assignment_id
        and a.status = 'published'
        and public.student_enrolled_in_offering(a.course_offering_id)
    )
    and score is null
    and feedback is null
    and graded_by is null
    and graded_at is null
  );

-- Instructor update remains offering-scoped (Phase 3). Content immutability is
-- enforced by trigger enforce_submission_content_immutable_for_instructor.

-- ===========================================================================
-- assignment_attachments
-- ===========================================================================
drop policy if exists assignment_attachments_select_enrolled_student on public.assignment_attachments;
create policy assignment_attachments_select_enrolled_student
  on public.assignment_attachments
  for select
  to authenticated
  using (
    public.is_student()
    and exists (
      select 1
      from public.assignments a
      where a.id = assignment_attachments.assignment_id
        and a.status = 'published'
        and public.student_enrolled_in_offering(a.course_offering_id)
    )
  );

drop policy if exists assignment_attachments_select_assigned_instructor on public.assignment_attachments;
create policy assignment_attachments_select_assigned_instructor
  on public.assignment_attachments
  for select
  to authenticated
  using (
    public.is_instructor()
    and exists (
      select 1
      from public.assignments a
      where a.id = assignment_attachments.assignment_id
        and public.instructor_assigned_to_offering(a.course_offering_id)
    )
  );

drop policy if exists assignment_attachments_insert_assigned_instructor on public.assignment_attachments;
create policy assignment_attachments_insert_assigned_instructor
  on public.assignment_attachments
  for insert
  to authenticated
  with check (
    public.is_instructor()
    and uploaded_by = auth.uid()
    and exists (
      select 1
      from public.assignments a
      where a.id = assignment_attachments.assignment_id
        and public.instructor_can_manage_offering(a.course_offering_id)
    )
  );

drop policy if exists assignment_attachments_update_assigned_instructor on public.assignment_attachments;
create policy assignment_attachments_update_assigned_instructor
  on public.assignment_attachments
  for update
  to authenticated
  using (
    public.is_instructor()
    and exists (
      select 1
      from public.assignments a
      where a.id = assignment_attachments.assignment_id
        and public.instructor_can_manage_offering(a.course_offering_id)
    )
  )
  with check (
    public.is_instructor()
    and exists (
      select 1
      from public.assignments a
      where a.id = assignment_attachments.assignment_id
        and public.instructor_can_manage_offering(a.course_offering_id)
    )
  );

drop policy if exists assignment_attachments_delete_assigned_instructor on public.assignment_attachments;
create policy assignment_attachments_delete_assigned_instructor
  on public.assignment_attachments
  for delete
  to authenticated
  using (
    public.is_instructor()
    and exists (
      select 1
      from public.assignments a
      where a.id = assignment_attachments.assignment_id
        and public.instructor_can_manage_offering(a.course_offering_id)
    )
  );

drop policy if exists assignment_attachments_admin_all on public.assignment_attachments;
create policy assignment_attachments_admin_select
  on public.assignment_attachments
  for select
  to authenticated
  using (public.is_admin());

create policy assignment_attachments_admin_insert
  on public.assignment_attachments
  for insert
  to authenticated
  with check (public.is_admin());

create policy assignment_attachments_admin_update
  on public.assignment_attachments
  for update
  to authenticated
  using (public.is_admin())
  with check (public.is_admin());

create policy assignment_attachments_admin_delete
  on public.assignment_attachments
  for delete
  to authenticated
  using (public.is_admin());

-- ===========================================================================
-- submission_files
-- ===========================================================================
drop policy if exists submission_files_select_own on public.submission_files;
create policy submission_files_select_own
  on public.submission_files
  for select
  to authenticated
  using (
    public.is_student()
    and exists (
      select 1
      from public.submissions s
      where s.id = submission_files.submission_id
        and s.student_id = auth.uid()
    )
  );

drop policy if exists submission_files_insert_own on public.submission_files;
create policy submission_files_insert_own
  on public.submission_files
  for insert
  to authenticated
  with check (
    public.is_student()
    and exists (
      select 1
      from public.submissions s
      where s.id = submission_files.submission_id
        and s.student_id = auth.uid()
        and s.status in ('draft', 'submitted', 'late', 'missing')
    )
  );

drop policy if exists submission_files_delete_own on public.submission_files;
create policy submission_files_delete_own
  on public.submission_files
  for delete
  to authenticated
  using (
    public.is_student()
    and exists (
      select 1
      from public.submissions s
      where s.id = submission_files.submission_id
        and s.student_id = auth.uid()
        and s.status in ('draft', 'submitted', 'late', 'missing')
    )
  );

drop policy if exists submission_files_select_assigned_instructor on public.submission_files;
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
        and public.instructor_can_view_offering(a.course_offering_id)
    )
  );

drop policy if exists submission_files_admin_select on public.submission_files;
create policy submission_files_admin_select
  on public.submission_files
  for select
  to authenticated
  using (public.is_admin());

create policy submission_files_admin_insert
  on public.submission_files
  for insert
  to authenticated
  with check (public.is_admin());

create policy submission_files_admin_delete
  on public.submission_files
  for delete
  to authenticated
  using (public.is_admin());

-- ===========================================================================
-- Authenticated GRANTs (production) — column-scoped where writes exist
-- ===========================================================================
grant select on table public.assignments to authenticated;
grant select on table public.submissions to authenticated;
grant select on table public.assignment_attachments to authenticated;
grant select on table public.submission_files to authenticated;

grant insert (
  course_offering_id,
  title,
  description,
  due_date,
  available_from,
  max_score,
  submission_type,
  status,
  allow_late_submissions,
  max_attempts,
  created_by
)
  on table public.assignments
  to authenticated;

grant update (
  title,
  description,
  due_date,
  available_from,
  max_score,
  submission_type,
  status,
  allow_late_submissions,
  max_attempts
)
  on table public.assignments
  to authenticated;

-- Direct submission INSERT kept for draft/admin/path compatibility + fixtures;
-- preferred student path is create_assignment_submission().
grant insert (
  assignment_id,
  student_id,
  attempt_number,
  text_content,
  file_url,
  status,
  submitted_at
)
  on table public.submissions
  to authenticated;

grant update (
  text_content,
  file_url,
  status,
  submitted_at
)
  on table public.submissions
  to authenticated;

-- Instructor grading columns (RLS + triggers still constrain).
grant update (
  score,
  feedback,
  status,
  graded_at,
  graded_by
)
  on table public.submissions
  to authenticated;

grant insert (
  assignment_id,
  file_name,
  storage_path,
  file_type,
  file_size,
  uploaded_by
)
  on table public.assignment_attachments
  to authenticated;

grant update (
  file_name,
  storage_path,
  file_type,
  file_size
)
  on table public.assignment_attachments
  to authenticated;

grant delete on table public.assignment_attachments to authenticated;

grant insert (
  submission_id,
  file_name,
  storage_path,
  file_type,
  file_size
)
  on table public.submission_files
  to authenticated;

grant delete on table public.submission_files to authenticated;
