-- Admin write grants for public.programs (parity with identity admin grants).
-- Forward-only. Not applied by the Programs UI task — requires explicit approval.
--
-- Context:
--   RLS already has programs_admin_insert / programs_admin_update (is_admin()).
--   Authenticated currently has SELECT only (learning_path grants).
--   Without INSERT/UPDATE, PostgREST returns privilege_deny before RLS.
--
-- Column-level UPDATE: code is immutable via app; grant omits code so clients
-- cannot rewrite the unique program code even if a bug bypasses the UI.
--
-- Out of scope: anon, DELETE, finance, academic_years / courses structure writes.

grant insert (code, name, program_type, description, duration, status)
  on table public.programs
  to authenticated;

grant update (name, program_type, description, duration, status)
  on table public.programs
  to authenticated;
