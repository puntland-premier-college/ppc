-- PPC RLS Phase 4 — Exams & Results
-- Tables: exams, exam_results
-- Reuses Phase 1–3 helpers only (no new helpers; exams has no created_by).
-- No schema changes. No table privilege grants. No Phase 1–3 policy/helper edits.
--
-- Reused:
--   is_admin, is_instructor, is_student
--   student_enrolled_in_offering(uuid)
--   instructor_assigned_to_offering(uuid)  — exam SELECT (any offering status)
--   instructor_can_view_offering(uuid)     — result SELECT: planned|active|completed
--   instructor_can_manage_offering(uuid)   — writes: planned|active

-- ===========================================================================
-- exams
-- ===========================================================================
create policy exams_select_enrolled_student
  on public.exams
  for select
  to authenticated
  using (
    public.is_student()
    and status in ('scheduled', 'open', 'closed', 'published')
    and public.student_enrolled_in_offering(course_offering_id)
  );

create policy exams_select_assigned_instructor
  on public.exams
  for select
  to authenticated
  using (
    public.is_instructor()
    and public.instructor_assigned_to_offering(course_offering_id)
  );

create policy exams_insert_assigned_instructor
  on public.exams
  for insert
  to authenticated
  with check (
    public.is_instructor()
    and public.instructor_can_manage_offering(course_offering_id)
  );

create policy exams_update_assigned_instructor
  on public.exams
  for update
  to authenticated
  using (
    public.is_instructor()
    and public.instructor_can_manage_offering(course_offering_id)
  )
  with check (
    public.is_instructor()
    and public.instructor_can_manage_offering(course_offering_id)
  );

create policy exams_admin_select
  on public.exams
  for select
  to authenticated
  using (public.is_admin());

create policy exams_admin_insert
  on public.exams
  for insert
  to authenticated
  with check (public.is_admin());

create policy exams_admin_update
  on public.exams
  for update
  to authenticated
  using (public.is_admin())
  with check (public.is_admin());

-- No student write. No DELETE.

-- ===========================================================================
-- exam_results
-- ===========================================================================
-- Students: own published results only, for offerings they are enrolled in.
create policy exam_results_select_own_published
  on public.exam_results
  for select
  to authenticated
  using (
    public.is_student()
    and student_id = auth.uid()
    and status = 'published'
    and exists (
      select 1
      from public.exams e
      where e.id = exam_results.exam_id
        and public.student_enrolled_in_offering(e.course_offering_id)
    )
  );

create policy exam_results_select_assigned_instructor
  on public.exam_results
  for select
  to authenticated
  using (
    public.is_instructor()
    and exists (
      select 1
      from public.exams e
      where e.id = exam_results.exam_id
        and public.instructor_can_view_offering(e.course_offering_id)
    )
  );

create policy exam_results_update_assigned_instructor
  on public.exam_results
  for update
  to authenticated
  using (
    public.is_instructor()
    and exists (
      select 1
      from public.exams e
      where e.id = exam_results.exam_id
        and public.instructor_can_manage_offering(e.course_offering_id)
    )
  )
  with check (
    public.is_instructor()
    and exists (
      select 1
      from public.exams e
      where e.id = exam_results.exam_id
        and public.instructor_can_manage_offering(e.course_offering_id)
    )
  );

create policy exam_results_admin_select
  on public.exam_results
  for select
  to authenticated
  using (public.is_admin());

create policy exam_results_admin_insert
  on public.exam_results
  for insert
  to authenticated
  with check (public.is_admin());

create policy exam_results_admin_update
  on public.exam_results
  for update
  to authenticated
  using (public.is_admin())
  with check (public.is_admin());

-- No student INSERT/UPDATE/DELETE.
-- No instructor INSERT (results created via admin/backend).
-- No DELETE.
