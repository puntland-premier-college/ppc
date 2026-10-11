-- PPC RLS Phase 6 — Lesson Progress
-- Table: lesson_progress
-- Reuses Phase 1–5 helpers. Does not modify prior policies/helpers/triggers.
-- Existing Stage 8 trigger remains:
--   lesson_progress_enrollment_consistency
--   (enforce_lesson_progress_enrollment_consistency)
-- Status/percent CHECKs remain intact.
--
-- New helper (required): student_can_track_lesson(uuid)
--   Resolves lesson → module → course under SECURITY DEFINER.
--   Requires lessons.is_published = true (aligns with Phase 2 student lesson visibility).
--   Enrollment check reuses student_enrolled_in_course(course_id).
--
-- No instructor policies (not required by current product model).

-- ===========================================================================
-- Helper
-- ===========================================================================
create or replace function public.student_can_track_lesson(p_lesson_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.lessons l
    join public.course_modules cm on cm.id = l.module_id
    where l.id = p_lesson_id
      and l.is_published = true
      and public.student_enrolled_in_course(cm.course_id)
  );
$$;

comment on function public.student_can_track_lesson(uuid) is
  'True if lesson is published and auth.uid() is enrolled|completed in any offering of its course.';

revoke all on function public.student_can_track_lesson(uuid) from public;
revoke all on function public.student_can_track_lesson(uuid) from anon;
grant execute on function public.student_can_track_lesson(uuid) to authenticated, service_role;

-- Non-admin cannot reassign progress identity (student_id / lesson_id).
create or replace function public.enforce_lesson_progress_identity_immutable()
returns trigger
language plpgsql
as $$
begin
  if public.is_admin() then
    return new;
  end if;

  if new.student_id is distinct from old.student_id
     or new.lesson_id is distinct from old.lesson_id then
    raise exception
      'non-admin users cannot change lesson_progress.student_id or lesson_progress.lesson_id';
  end if;

  return new;
end;
$$;

create trigger lesson_progress_enforce_identity_immutable
  before update on public.lesson_progress
  for each row
  execute function public.enforce_lesson_progress_identity_immutable();

revoke all on function public.enforce_lesson_progress_identity_immutable() from public;

-- ===========================================================================
-- lesson_progress
-- ===========================================================================
create policy lesson_progress_select_own
  on public.lesson_progress
  for select
  to authenticated
  using (
    public.is_student()
    and student_id = auth.uid()
    and public.student_can_track_lesson(lesson_id)
  );

create policy lesson_progress_insert_own
  on public.lesson_progress
  for insert
  to authenticated
  with check (
    public.is_student()
    and student_id = auth.uid()
    and public.student_can_track_lesson(lesson_id)
  );

create policy lesson_progress_update_own
  on public.lesson_progress
  for update
  to authenticated
  using (
    public.is_student()
    and student_id = auth.uid()
    and public.student_can_track_lesson(lesson_id)
  )
  with check (
    public.is_student()
    and student_id = auth.uid()
    and public.student_can_track_lesson(lesson_id)
  );

create policy lesson_progress_admin_select
  on public.lesson_progress
  for select
  to authenticated
  using (public.is_admin());

create policy lesson_progress_admin_insert
  on public.lesson_progress
  for insert
  to authenticated
  with check (public.is_admin());

create policy lesson_progress_admin_update
  on public.lesson_progress
  for update
  to authenticated
  using (public.is_admin())
  with check (public.is_admin());

-- No DELETE. No instructor policies.
-- Stage 8 enrollment consistency trigger remains the authoritative
-- insert/update-of-identity enrollment gate.
