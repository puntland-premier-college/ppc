-- Phase 2A — minimum authenticated grants for the student learning path.
-- Forward-only. No RLS policy changes. No finance. No user_roles client access.
--
-- Context:
--   RLS and helpers already exist (Phases 1–2, 6). Authenticated clients currently
--   have SELECT only on public.profiles. Without these GRANTs, PostgREST returns
--   privilege_deny before RLS can filter rows.
--
-- Intended client path (student JWT):
--   student_profiles → enrollments → course_enrollments → course_offerings
--   → courses / modules / lessons / lesson_materials → lesson_progress
--   plus catalog context: programs, academic_years, semesters.
--
-- Row safety remains entirely in existing RLS policies. This migration only
-- restores table privileges that Stage REVOKE ALL removed.
--
-- Explicitly out of scope:
--   - anon grants
--   - user_roles SELECT/INSERT/UPDATE/DELETE
--   - finance tables
--   - DELETE on any table
--   - catalog INSERT/UPDATE (admin/instructor writes stay service-role / later phase)
--   - copying tests/security/fixtures/apply-local-test-grants.sql

-- ---------------------------------------------------------------------------
-- SELECT — identity + academic catalog + enrollment + content
-- ---------------------------------------------------------------------------
grant select on table public.student_profiles to authenticated;
grant select on table public.programs to authenticated;
grant select on table public.academic_years to authenticated;
grant select on table public.semesters to authenticated;
grant select on table public.courses to authenticated;
grant select on table public.course_offerings to authenticated;
grant select on table public.course_modules to authenticated;
grant select on table public.lessons to authenticated;
grant select on table public.lesson_materials to authenticated;
grant select on table public.enrollments to authenticated;
grant select on table public.course_enrollments to authenticated;
grant select on table public.lesson_progress to authenticated;

-- ---------------------------------------------------------------------------
-- Student progress writes (policies: lesson_progress_insert_own / _update_own)
-- ---------------------------------------------------------------------------
grant insert, update on table public.lesson_progress to authenticated;
