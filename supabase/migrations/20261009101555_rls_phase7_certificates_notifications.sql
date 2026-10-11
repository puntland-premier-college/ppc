-- PPC RLS Phase 7 — Certificates & Notifications
-- Tables: certificates, notifications
-- Reuses Phase 1 helpers: is_admin(), is_student().
-- Does not modify prior policies/helpers or Stage 9 triggers/constraints.
-- Existing Stage 9 protections remain:
--   certificates_student_consistency
--   certificates_enrollment_completed
--   certificates_set_updated_at
--   notifications_read_consistency (CHECK)
--
-- Column-level UPDATE restriction for notifications cannot be expressed in RLS;
-- a narrow BEFORE UPDATE trigger mirrors prior identity-immutable patterns.

-- ===========================================================================
-- notifications — non-admin may only toggle read state
-- ===========================================================================
create or replace function public.enforce_notification_update_restrictions()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if public.is_admin() then
    return new;
  end if;

  if new.id is distinct from old.id
     or new.user_id is distinct from old.user_id
     or new.title is distinct from old.title
     or new.message is distinct from old.message
     or new.type is distinct from old.type
     or new.reference_type is distinct from old.reference_type
     or new.reference_id is distinct from old.reference_id
     or new.created_at is distinct from old.created_at then
    raise exception
      'non-admin users can only update notifications.is_read and notifications.read_at';
  end if;

  return new;
end;
$$;

create trigger notifications_enforce_update_restrictions
  before update on public.notifications
  for each row
  execute function public.enforce_notification_update_restrictions();

revoke all on function public.enforce_notification_update_restrictions() from public;
revoke all on function public.enforce_notification_update_restrictions() from anon;

-- ===========================================================================
-- certificates
-- ===========================================================================
create policy certificates_select_own
  on public.certificates
  for select
  to authenticated
  using (
    public.is_student()
    and student_id = auth.uid()
  );

create policy certificates_admin_select
  on public.certificates
  for select
  to authenticated
  using (public.is_admin());

create policy certificates_admin_insert
  on public.certificates
  for insert
  to authenticated
  with check (public.is_admin());

create policy certificates_admin_update
  on public.certificates
  for update
  to authenticated
  using (public.is_admin())
  with check (public.is_admin());

-- No student INSERT/UPDATE/DELETE. No DELETE for any role.
-- Stage 9 consistency + completion triggers remain authoritative for issuance.

-- ===========================================================================
-- notifications
-- ===========================================================================
create policy notifications_select_own
  on public.notifications
  for select
  to authenticated
  using (user_id = auth.uid());

create policy notifications_update_own
  on public.notifications
  for update
  to authenticated
  using (user_id = auth.uid())
  with check (user_id = auth.uid());

create policy notifications_admin_select
  on public.notifications
  for select
  to authenticated
  using (public.is_admin());

create policy notifications_admin_insert
  on public.notifications
  for insert
  to authenticated
  with check (public.is_admin());

create policy notifications_admin_update
  on public.notifications
  for update
  to authenticated
  using (public.is_admin())
  with check (public.is_admin());

-- No user INSERT. No DELETE for any role.
-- notifications_read_consistency CHECK still enforces is_read/read_at pairing.
-- notifications_enforce_update_restrictions blocks non-admin content/ownership changes.
