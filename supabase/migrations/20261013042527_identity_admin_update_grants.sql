-- Phase 4B.1 — minimum authenticated UPDATE grants for identity editing.
-- Forward-only. No RLS / trigger / schema / policy changes. No finance.
--
-- Context:
--   Admin UPDATE RLS already exists:
--     profiles_admin_update
--     student_profiles_admin_update
--     instructor_profiles_admin_update
--   Non-admin status/id protection: profiles_enforce_immutable_identity_fields
--   Production currently grants SELECT on profiles + student_profiles only.
--   Without UPDATE (and, for instructor_profiles, SELECT), PostgREST returns
--   privilege_deny before RLS can authorize an admin write.
--
-- Intended server path (authenticated JWT after requirePortal("admin")):
--   UPDATE profiles SET full_name, phone, city, country, date_of_birth, status
--     WHERE id = <target user id>
--   UPDATE student_profiles SET status WHERE user_id = <target>
--     (status only — keeps list mapping in sync; student_number excluded)
--   UPDATE instructor_profiles SET specialization, bio, status
--     WHERE user_id = <target> (instructor_number excluded)
--
-- Why instructor_profiles SELECT:
--   PostgreSQL requires SELECT on columns used in UPDATE … WHERE filters.
--   PostgREST also needs SELECT to return/represent the updated row.
--   Existing RLS already limits rows (own + admin). Table SELECT matches the
--   student_profiles grant pattern; no anon and no INSERT/DELETE here.
--
-- Column-level UPDATE (not table UPDATE) so email, ids, academic numbers,
-- admission_date, avatar_url, and timestamps cannot be written via this grant.
--
-- Known remaining blocker (not fixed here — no policy changes in this phase):
--   profiles_admin_update WITH CHECK includes
--     exists (select 1 from auth.users u where u.id = profiles.id)
--   authenticated cannot SELECT auth.users, so ANY profiles UPDATE under the
--   authenticated role fails with privilege deny when that expression is
--   evaluated (including own-row updates via OR'd permissive policies).
--   student_profiles / instructor_profiles admin UPDATEs are not affected
--   (their WITH CHECK references public.profiles only).
--
-- Explicitly out of scope:
--   - anon privileges
--   - INSERT / DELETE on any identity table
--   - user_roles privileges
--   - finance tables
--   - RLS / policy / trigger changes
--   - copying tests/security/fixtures/apply-local-test-grants.sql wholesale
--   - granting SELECT on auth.users

-- ---------------------------------------------------------------------------
-- profiles — approved identity fields only
-- ---------------------------------------------------------------------------
grant update (full_name, phone, city, country, date_of_birth, status)
  on table public.profiles
  to authenticated;

-- ---------------------------------------------------------------------------
-- student_profiles — status sync only (student_number / user_id not granted)
-- ---------------------------------------------------------------------------
grant update (status)
  on table public.student_profiles
  to authenticated;

-- ---------------------------------------------------------------------------
-- instructor_profiles — SELECT for WHERE/RETURNING; UPDATE approved columns
-- ---------------------------------------------------------------------------
grant select on table public.instructor_profiles to authenticated;

grant update (specialization, bio, status)
  on table public.instructor_profiles
  to authenticated;
