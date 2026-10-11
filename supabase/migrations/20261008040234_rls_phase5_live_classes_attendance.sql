-- PPC RLS Phase 5 — Live Classes & Attendance
-- Tables: live_classes, attendance_records
-- Reuses Phase 1–4 helpers. Does not modify prior policies/helpers/triggers.
-- Existing Stage 7 triggers remain:
--   live_classes_instructor_consistency
--   attendance_enrollment_consistency
--   attendance_left_after_joined (CHECK)
--
-- New helper (required): is_enrolled_in_offering(student_id, offering_id)
--   student_enrolled_in_offering() only checks auth.uid(); instructor attendance
--   writes must validate the TARGET student.

-- ===========================================================================
-- Helper
-- ===========================================================================
create or replace function public.is_enrolled_in_offering(
  p_student_id uuid,
  p_offering_id uuid
)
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
      and e.student_id = p_student_id
      and ce.status in ('enrolled', 'completed')
  );
$$;

comment on function public.is_enrolled_in_offering(uuid, uuid) is
  'True if p_student_id has enrolled|completed course_enrollment for p_offering_id.';

revoke all on function public.is_enrolled_in_offering(uuid, uuid) from public;
revoke all on function public.is_enrolled_in_offering(uuid, uuid) from anon;
grant execute on function public.is_enrolled_in_offering(uuid, uuid) to authenticated, service_role;

-- ===========================================================================
-- live_classes
-- ===========================================================================
create policy live_classes_select_enrolled_student
  on public.live_classes
  for select
  to authenticated
  using (
    public.is_student()
    and status in ('scheduled', 'live', 'completed')
    and public.student_enrolled_in_offering(course_offering_id)
  );

create policy live_classes_select_assigned_instructor
  on public.live_classes
  for select
  to authenticated
  using (
    public.is_instructor()
    and public.instructor_assigned_to_offering(course_offering_id)
  );

create policy live_classes_insert_assigned_instructor
  on public.live_classes
  for insert
  to authenticated
  with check (
    public.is_instructor()
    and public.instructor_can_manage_offering(course_offering_id)
    and instructor_id = auth.uid()
  );

create policy live_classes_update_assigned_instructor
  on public.live_classes
  for update
  to authenticated
  using (
    public.is_instructor()
    and public.instructor_can_manage_offering(course_offering_id)
  )
  with check (
    public.is_instructor()
    and public.instructor_can_manage_offering(course_offering_id)
    and instructor_id = auth.uid()
  );

create policy live_classes_admin_select
  on public.live_classes
  for select
  to authenticated
  using (public.is_admin());

create policy live_classes_admin_insert
  on public.live_classes
  for insert
  to authenticated
  with check (public.is_admin());

create policy live_classes_admin_update
  on public.live_classes
  for update
  to authenticated
  using (public.is_admin())
  with check (public.is_admin());

-- No student write. No DELETE.
-- Stage 7 trigger still enforces instructor_id = offering.instructor_id.

-- ===========================================================================
-- attendance_records
-- ===========================================================================
-- Non-admin cannot reassign attendance identity (student_id / live_class_id).
-- Legitimate instructor updates to status / joined_at / left_at remain allowed.
create or replace function public.enforce_attendance_identity_immutable()
returns trigger
language plpgsql
as $$
begin
  if public.is_admin() then
    return new;
  end if;

  if new.student_id is distinct from old.student_id
     or new.live_class_id is distinct from old.live_class_id then
    raise exception
      'non-admin users cannot change attendance_records.student_id or attendance_records.live_class_id';
  end if;

  return new;
end;
$$;

create trigger attendance_records_enforce_identity_immutable
  before update on public.attendance_records
  for each row
  execute function public.enforce_attendance_identity_immutable();

revoke all on function public.enforce_attendance_identity_immutable() from public;

create policy attendance_records_select_own
  on public.attendance_records
  for select
  to authenticated
  using (
    public.is_student()
    and student_id = auth.uid()
    and exists (
      select 1
      from public.live_classes lc
      where lc.id = attendance_records.live_class_id
        and public.student_enrolled_in_offering(lc.course_offering_id)
    )
  );

create policy attendance_records_select_assigned_instructor
  on public.attendance_records
  for select
  to authenticated
  using (
    public.is_instructor()
    and exists (
      select 1
      from public.live_classes lc
      where lc.id = attendance_records.live_class_id
        and public.instructor_can_view_offering(lc.course_offering_id)
    )
  );

create policy attendance_records_insert_assigned_instructor
  on public.attendance_records
  for insert
  to authenticated
  with check (
    public.is_instructor()
    and exists (
      select 1
      from public.live_classes lc
      where lc.id = attendance_records.live_class_id
        and public.instructor_can_manage_offering(lc.course_offering_id)
        and public.is_enrolled_in_offering(
          attendance_records.student_id,
          lc.course_offering_id
        )
    )
  );

create policy attendance_records_update_assigned_instructor
  on public.attendance_records
  for update
  to authenticated
  using (
    public.is_instructor()
    and exists (
      select 1
      from public.live_classes lc
      where lc.id = attendance_records.live_class_id
        and public.instructor_can_manage_offering(lc.course_offering_id)
    )
  )
  with check (
    public.is_instructor()
    and exists (
      select 1
      from public.live_classes lc
      where lc.id = attendance_records.live_class_id
        and public.instructor_can_manage_offering(lc.course_offering_id)
        and public.is_enrolled_in_offering(
          attendance_records.student_id,
          lc.course_offering_id
        )
    )
  );

create policy attendance_records_admin_select
  on public.attendance_records
  for select
  to authenticated
  using (public.is_admin());

create policy attendance_records_admin_insert
  on public.attendance_records
  for insert
  to authenticated
  with check (public.is_admin());

create policy attendance_records_admin_update
  on public.attendance_records
  for update
  to authenticated
  using (public.is_admin())
  with check (public.is_admin());

-- No student write. No DELETE.
-- Stage 7 enrollment consistency trigger remains as second line of defense.
