-- PPC RLS Phase 2 — privilege hotfix
-- Explicitly revoke anon EXECUTE on Phase 2 course helpers.
-- No policy, table privilege, or function body changes.

revoke all on function public.student_enrolled_in_course(uuid) from anon;
revoke all on function public.instructor_can_manage_course(uuid) from anon;
