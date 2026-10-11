-- PPC RLS Phase 7 — privilege hotfix
-- Explicitly revoke EXECUTE on the notifications update-restriction trigger
-- function from PUBLIC, anon, and authenticated.
-- No policy, table privilege, trigger, or function body changes.
-- service_role EXECUTE is intentionally left unchanged.

revoke all on function public.enforce_notification_update_restrictions() from public;
revoke all on function public.enforce_notification_update_restrictions() from anon;
revoke all on function public.enforce_notification_update_restrictions() from authenticated;
