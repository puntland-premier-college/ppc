-- PPC RLS Phase 2 — Enrollment & Learning Content
-- Tables: enrollments, course_enrollments, course_modules, lessons, lesson_materials
-- Reuses Phase 1 helpers: has_role, is_admin, is_instructor, is_student,
--   student_can_view_course_offering.
-- No schema changes. No table privilege grants. No Phase 1 policy changes.
--
-- New helpers (course-scoped; Phase 1 offering helper is insufficient):
--   student_enrolled_in_course(uuid)
--   instructor_can_manage_course(uuid) — planned|active offerings only
-- Both SECURITY DEFINER to avoid RLS recursion across
-- enrollments ↔ course_enrollments ↔ course_offerings ↔ content.

-- ===========================================================================
-- Helpers (genuinely required — course-level access, not offering-level)
-- ===========================================================================
create or replace function public.student_enrolled_in_course(p_course_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.course_enrollments ce
    join public.course_offerings co on co.id = ce.course_offering_id
    join public.enrollments e on e.id = ce.enrollment_id
    where e.student_id = auth.uid()
      and co.course_id = p_course_id
      and ce.status in ('enrolled', 'completed')
  );
$$;

create or replace function public.instructor_can_manage_course(p_course_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.course_offerings co
    where co.course_id = p_course_id
      and co.instructor_id = auth.uid()
      and co.status in ('planned', 'active')
  );
$$;

comment on function public.student_enrolled_in_course(uuid) is
  'True if auth.uid() has enrolled|completed course_enrollment on any offering of the course.';
comment on function public.instructor_can_manage_course(uuid) is
  'True if auth.uid() is instructor on a planned|active course_offering of the course.';

revoke all on function public.student_enrolled_in_course(uuid) from public;
revoke all on function public.instructor_can_manage_course(uuid) from public;
grant execute on function public.student_enrolled_in_course(uuid) to authenticated, service_role;
grant execute on function public.instructor_can_manage_course(uuid) to authenticated, service_role;

-- ===========================================================================
-- enrollments
-- ===========================================================================
create policy enrollments_select_own
  on public.enrollments
  for select
  to authenticated
  using (
    public.is_student()
    and student_id = auth.uid()
  );

create policy enrollments_admin_select
  on public.enrollments
  for select
  to authenticated
  using (public.is_admin());

create policy enrollments_admin_insert
  on public.enrollments
  for insert
  to authenticated
  with check (public.is_admin());

create policy enrollments_admin_update
  on public.enrollments
  for update
  to authenticated
  using (public.is_admin())
  with check (public.is_admin());

-- No instructor general access. No DELETE.

-- ===========================================================================
-- course_enrollments
-- ===========================================================================
create policy course_enrollments_select_own
  on public.course_enrollments
  for select
  to authenticated
  using (
    public.is_student()
    and exists (
      select 1
      from public.enrollments e
      where e.id = course_enrollments.enrollment_id
        and e.student_id = auth.uid()
    )
  );

create policy course_enrollments_instructor_select
  on public.course_enrollments
  for select
  to authenticated
  using (
    public.is_instructor()
    and exists (
      select 1
      from public.course_offerings co
      where co.id = course_enrollments.course_offering_id
        and co.instructor_id = auth.uid()
    )
  );

create policy course_enrollments_admin_select
  on public.course_enrollments
  for select
  to authenticated
  using (public.is_admin());

create policy course_enrollments_admin_insert
  on public.course_enrollments
  for insert
  to authenticated
  with check (public.is_admin());

create policy course_enrollments_admin_update
  on public.course_enrollments
  for update
  to authenticated
  using (public.is_admin())
  with check (public.is_admin());

-- No DELETE.

-- ===========================================================================
-- course_modules
-- ===========================================================================
create policy course_modules_select_enrolled_student
  on public.course_modules
  for select
  to authenticated
  using (
    public.is_student()
    and public.student_enrolled_in_course(course_id)
  );

create policy course_modules_select_assigned_instructor
  on public.course_modules
  for select
  to authenticated
  using (
    public.is_instructor()
    and public.instructor_can_manage_course(course_id)
  );

create policy course_modules_insert_assigned_instructor
  on public.course_modules
  for insert
  to authenticated
  with check (
    public.is_instructor()
    and public.instructor_can_manage_course(course_id)
  );

create policy course_modules_update_assigned_instructor
  on public.course_modules
  for update
  to authenticated
  using (
    public.is_instructor()
    and public.instructor_can_manage_course(course_id)
  )
  with check (
    public.is_instructor()
    and public.instructor_can_manage_course(course_id)
  );

create policy course_modules_admin_select
  on public.course_modules
  for select
  to authenticated
  using (public.is_admin());

create policy course_modules_admin_insert
  on public.course_modules
  for insert
  to authenticated
  with check (public.is_admin());

create policy course_modules_admin_update
  on public.course_modules
  for update
  to authenticated
  using (public.is_admin())
  with check (public.is_admin());

-- No DELETE. Students cannot write.

-- ===========================================================================
-- lessons
-- ===========================================================================
create policy lessons_select_published_enrolled_student
  on public.lessons
  for select
  to authenticated
  using (
    public.is_student()
    and is_published = true
    and exists (
      select 1
      from public.course_modules cm
      where cm.id = lessons.module_id
        and public.student_enrolled_in_course(cm.course_id)
    )
  );

create policy lessons_select_assigned_instructor
  on public.lessons
  for select
  to authenticated
  using (
    public.is_instructor()
    and exists (
      select 1
      from public.course_modules cm
      where cm.id = lessons.module_id
        and public.instructor_can_manage_course(cm.course_id)
    )
  );

create policy lessons_insert_assigned_instructor
  on public.lessons
  for insert
  to authenticated
  with check (
    public.is_instructor()
    and exists (
      select 1
      from public.course_modules cm
      where cm.id = lessons.module_id
        and public.instructor_can_manage_course(cm.course_id)
    )
  );

create policy lessons_update_assigned_instructor
  on public.lessons
  for update
  to authenticated
  using (
    public.is_instructor()
    and exists (
      select 1
      from public.course_modules cm
      where cm.id = lessons.module_id
        and public.instructor_can_manage_course(cm.course_id)
    )
  )
  with check (
    public.is_instructor()
    and exists (
      select 1
      from public.course_modules cm
      where cm.id = lessons.module_id
        and public.instructor_can_manage_course(cm.course_id)
    )
  );

create policy lessons_admin_select
  on public.lessons
  for select
  to authenticated
  using (public.is_admin());

create policy lessons_admin_insert
  on public.lessons
  for insert
  to authenticated
  with check (public.is_admin());

create policy lessons_admin_update
  on public.lessons
  for update
  to authenticated
  using (public.is_admin())
  with check (public.is_admin());

-- No DELETE. Students cannot write. Unpublished visible to instructor/admin only.

-- ===========================================================================
-- lesson_materials
-- ===========================================================================
create policy lesson_materials_select_published_enrolled_student
  on public.lesson_materials
  for select
  to authenticated
  using (
    public.is_student()
    and exists (
      select 1
      from public.lessons l
      join public.course_modules cm on cm.id = l.module_id
      where l.id = lesson_materials.lesson_id
        and l.is_published = true
        and public.student_enrolled_in_course(cm.course_id)
    )
  );

create policy lesson_materials_select_assigned_instructor
  on public.lesson_materials
  for select
  to authenticated
  using (
    public.is_instructor()
    and exists (
      select 1
      from public.lessons l
      join public.course_modules cm on cm.id = l.module_id
      where l.id = lesson_materials.lesson_id
        and public.instructor_can_manage_course(cm.course_id)
    )
  );

create policy lesson_materials_insert_assigned_instructor
  on public.lesson_materials
  for insert
  to authenticated
  with check (
    public.is_instructor()
    and exists (
      select 1
      from public.lessons l
      join public.course_modules cm on cm.id = l.module_id
      where l.id = lesson_materials.lesson_id
        and public.instructor_can_manage_course(cm.course_id)
    )
  );

create policy lesson_materials_update_assigned_instructor
  on public.lesson_materials
  for update
  to authenticated
  using (
    public.is_instructor()
    and exists (
      select 1
      from public.lessons l
      join public.course_modules cm on cm.id = l.module_id
      where l.id = lesson_materials.lesson_id
        and public.instructor_can_manage_course(cm.course_id)
    )
  )
  with check (
    public.is_instructor()
    and exists (
      select 1
      from public.lessons l
      join public.course_modules cm on cm.id = l.module_id
      where l.id = lesson_materials.lesson_id
        and public.instructor_can_manage_course(cm.course_id)
    )
  );

create policy lesson_materials_admin_select
  on public.lesson_materials
  for select
  to authenticated
  using (public.is_admin());

create policy lesson_materials_admin_insert
  on public.lesson_materials
  for insert
  to authenticated
  with check (public.is_admin());

create policy lesson_materials_admin_update
  on public.lesson_materials
  for update
  to authenticated
  using (public.is_admin())
  with check (public.is_admin());

-- No DELETE. Students cannot write.
