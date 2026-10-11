-- PPC RLS Phase 1 — privilege hotfix
-- Explicitly revoke anon EXECUTE on Phase 1 role helpers.
-- No policy, table privilege, or function body changes.
-- authenticated and service_role EXECUTE remain unchanged.

revoke all on function public.has_role(text) from anon;
revoke all on function public.is_admin() from anon;
revoke all on function public.is_instructor() from anon;
revoke all on function public.is_student() from anon;
revoke all on function public.student_can_view_course_offering(uuid) from anon;
