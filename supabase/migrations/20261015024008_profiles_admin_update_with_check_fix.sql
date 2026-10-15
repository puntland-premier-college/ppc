-- Phase 4B.2 — fix profiles_admin_update WITH CHECK privilege deny.
-- Forward-only. No grants on auth.users. No anon privileges. No finance.
--
-- Problem:
--   profiles_admin_update WITH CHECK was:
--     public.is_admin()
--     and exists (select 1 from auth.users u where u.id = profiles.id)
--   authenticated has no SELECT on auth.users. PostgreSQL evaluates permissive
--   policy WITH CHECK expressions together; the auth.users probe raises
--   privilege_deny even when profiles_update_own would otherwise allow a
--   self-update (id = auth.uid()). Admin updates fail the same way.
--
-- Why no SECURITY DEFINER auth.users helper:
--   profiles.id already has FK: references auth.users (id) on delete cascade.
--   That FK already rejects NEW.id values that are not Auth users.
--   Phase 4B.1 also withholds column UPDATE privilege on profiles.id for
--   authenticated, so PostgREST/session clients cannot rewrite the PK.
--   A helper that answers "does this uuid exist in auth.users?" would be an
--   unnecessary existence oracle; removing the redundant EXISTS is safer.
--
-- Change:
--   Recreate profiles_admin_update with WITH CHECK (public.is_admin()) only.
--   USING remains public.is_admin(). Other profiles policies and the
--   profiles_enforce_immutable_identity_fields trigger are unchanged.
--
-- Depends on (already in history; not duplicated here):
--   20261013042527_identity_admin_update_grants.sql

drop policy if exists profiles_admin_update on public.profiles;

create policy profiles_admin_update
  on public.profiles
  for update
  to authenticated
  using (public.is_admin())
  with check (public.is_admin());

comment on policy profiles_admin_update on public.profiles is
  'Admin UPDATE any profile row. WITH CHECK is is_admin() only; auth.users '
  'existence is enforced by profiles.id FK and by withholding UPDATE on id.';
