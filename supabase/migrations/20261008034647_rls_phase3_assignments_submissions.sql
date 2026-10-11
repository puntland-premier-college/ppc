-- PPC RLS Phase 3 — Assignments & Submissions
-- Tables: assignments, submissions
-- Reuses Phase 1/2: is_admin, is_instructor, is_student (and role stack).
-- Does NOT modify Phase 1/2 helpers or policies. No table privilege grants.
--
-- New offering-scoped helpers (Phase 2 course helpers are wrong granularity):
--   student_enrolled_in_offering(uuid)
--   instructor_assigned_to_offering(uuid) — assignment SELECT (any offering status)
--   instructor_can_view_offering(uuid)    — submission SELECT: planned|active|completed
--   instructor_can_manage_offering(uuid)  — writes: planned|active only
--
-- student_can_view_course_offering (Phase 1) is program-path based and is NOT
-- used here; assignment eligibility follows course_enrollment (Stage 5).

-- ===========================================================================
-- Helpers
-- ===========================================================================
create or replace function public.student_enrolled_in_offering(p_offering_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.course_enrollments ce
    join public.enrollments e on e.id = ce.enrollment_id
    where ce.course_offering_id = p_offering_id
      and e.student_id = auth.uid()
      and ce.status in ('enrolled', 'completed')
  );
$$;

create or replace function public.instructor_assigned_to_offering(p_offering_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.course_offerings co
    where co.id = p_offering_id
      and co.instructor_id = auth.uid()
  );
$$;

create or replace function public.instructor_can_view_offering(p_offering_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.course_offerings co
    where co.id = p_offering_id
      and co.instructor_id = auth.uid()
      and co.status in ('planned', 'active', 'completed')
  );
$$;

create or replace function public.instructor_can_manage_offering(p_offering_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.course_offerings co
    where co.id = p_offering_id
      and co.instructor_id = auth.uid()
      and co.status in ('planned', 'active')
  );
$$;

comment on function public.student_enrolled_in_offering(uuid) is
  'True if auth.uid() has enrolled|completed course_enrollment for the offering.';
comment on function public.instructor_assigned_to_offering(uuid) is
  'True if auth.uid() is the instructor on the offering (any status).';
comment on function public.instructor_can_view_offering(uuid) is
  'True if auth.uid() is instructor on a planned|active|completed offering (excludes cancelled).';
comment on function public.instructor_can_manage_offering(uuid) is
  'True if auth.uid() is instructor on a planned|active offering.';

revoke all on function public.student_enrolled_in_offering(uuid) from public;
revoke all on function public.student_enrolled_in_offering(uuid) from anon;
revoke all on function public.instructor_assigned_to_offering(uuid) from public;
revoke all on function public.instructor_assigned_to_offering(uuid) from anon;
revoke all on function public.instructor_can_view_offering(uuid) from public;
revoke all on function public.instructor_can_view_offering(uuid) from anon;
revoke all on function public.instructor_can_manage_offering(uuid) from public;
revoke all on function public.instructor_can_manage_offering(uuid) from anon;

grant execute on function public.student_enrolled_in_offering(uuid) to authenticated, service_role;
grant execute on function public.instructor_assigned_to_offering(uuid) to authenticated, service_role;
grant execute on function public.instructor_can_view_offering(uuid) to authenticated, service_role;
grant execute on function public.instructor_can_manage_offering(uuid) to authenticated, service_role;

-- Non-admin cannot change submission ownership (student_id / assignment_id).
create or replace function public.enforce_submission_identity_immutable()
returns trigger
language plpgsql
as $$
begin
  if public.is_admin() then
    return new;
  end if;

  if new.student_id is distinct from old.student_id
     or new.assignment_id is distinct from old.assignment_id then
    raise exception
      'non-admin users cannot change submissions.student_id or submissions.assignment_id';
  end if;

  return new;
end;
$$;

create trigger submissions_enforce_identity_immutable
  before update on public.submissions
  for each row
  execute function public.enforce_submission_identity_immutable();

revoke all on function public.enforce_submission_identity_immutable() from public;

-- ===========================================================================
-- assignments
-- ===========================================================================
create policy assignments_select_enrolled_student
  on public.assignments
  for select
  to authenticated
  using (
    public.is_student()
    and status = 'published'
    and public.student_enrolled_in_offering(course_offering_id)
  );

create policy assignments_select_assigned_instructor
  on public.assignments
  for select
  to authenticated
  using (
    public.is_instructor()
    and public.instructor_assigned_to_offering(course_offering_id)
  );

create policy assignments_insert_assigned_instructor
  on public.assignments
  for insert
  to authenticated
  with check (
    public.is_instructor()
    and public.instructor_can_manage_offering(course_offering_id)
    and created_by = auth.uid()
  );

create policy assignments_update_assigned_instructor
  on public.assignments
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

create policy assignments_admin_select
  on public.assignments
  for select
  to authenticated
  using (public.is_admin());

create policy assignments_admin_insert
  on public.assignments
  for insert
  to authenticated
  with check (public.is_admin());

create policy assignments_admin_update
  on public.assignments
  for update
  to authenticated
  using (public.is_admin())
  with check (public.is_admin());

-- No student write. No DELETE.

-- ===========================================================================
-- submissions
-- ===========================================================================
create policy submissions_select_own
  on public.submissions
  for select
  to authenticated
  using (
    public.is_student()
    and student_id = auth.uid()
  );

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
        and public.student_enrolled_in_offering(a.course_offering_id)
    )
    and score is null
    and feedback is null
    and graded_by is null
    and graded_at is null
    and status in ('draft', 'submitted', 'late', 'missing')
  );

-- Student may update own non-graded submissions; cannot set grading fields
-- or escalate status to graded/returned.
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
        and public.student_enrolled_in_offering(a.course_offering_id)
    )
    and score is null
    and feedback is null
    and graded_by is null
    and graded_at is null
  );

create policy submissions_select_assigned_instructor
  on public.submissions
  for select
  to authenticated
  using (
    public.is_instructor()
    and exists (
      select 1
      from public.assignments a
      where a.id = submissions.assignment_id
        and public.instructor_can_view_offering(a.course_offering_id)
    )
  );

create policy submissions_update_assigned_instructor
  on public.submissions
  for update
  to authenticated
  using (
    public.is_instructor()
    and exists (
      select 1
      from public.assignments a
      where a.id = submissions.assignment_id
        and public.instructor_can_manage_offering(a.course_offering_id)
    )
  )
  with check (
    public.is_instructor()
    and exists (
      select 1
      from public.assignments a
      where a.id = submissions.assignment_id
        and public.instructor_can_manage_offering(a.course_offering_id)
    )
  );

create policy submissions_admin_select
  on public.submissions
  for select
  to authenticated
  using (public.is_admin());

create policy submissions_admin_insert
  on public.submissions
  for insert
  to authenticated
  with check (public.is_admin());

create policy submissions_admin_update
  on public.submissions
  for update
  to authenticated
  using (public.is_admin())
  with check (public.is_admin());

-- No instructor INSERT. No DELETE.
