-- Course content writes (modules, lessons, lesson materials).
--
-- RLS INSERT/UPDATE policies for admins and the assigned instructor have existed since
-- the learning-content RLS phase, but the authenticated role never received the table
-- privileges in a migration (they lived only in tests/security/fixtures/apply-local-test-grants.sql),
-- so on a fresh database every "Add module / Add lesson / Add content" failed with
-- "permission denied". This grants exactly what the app uses: INSERT and UPDATE.
-- No DELETE (the app never deletes content). No anon grants. Policies are unchanged
-- and still limit writes to is_admin() or instructor_can_manage_course(course).
-- Idempotent: re-granting an existing privilege is a no-op.

grant insert, update on table public.course_modules to authenticated;
grant insert, update on table public.lessons to authenticated;
grant insert, update on table public.lesson_materials to authenticated;
