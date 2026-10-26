-- Allow instructors to update their own specialization and bio.
-- Column UPDATE grants already exist (identity_admin_update_grants).
-- Status and instructor_number remain immutable via grants / app validation.

create policy instructor_profiles_update_own
  on public.instructor_profiles
  for update
  to authenticated
  using (user_id = auth.uid())
  with check (user_id = auth.uid());
