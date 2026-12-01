-- PPC Phase 2 follow-up — revoke auto-granted anon table privileges on org tables.
-- Applied after academic_org_rls_and_grants: Supabase CREATE TABLE defaulted
-- INSERT/UPDATE/DELETE to anon; RLS would still deny, but Stage 2 pattern revokes.
-- Also removes unintended authenticated DELETE on faculties/departments.

revoke all on table public.faculties from anon;
revoke all on table public.departments from anon;
revoke all on table public.program_courses from anon;

revoke delete on table public.faculties from authenticated;
revoke delete on table public.departments from authenticated;

-- Re-assert intended authenticated privileges (idempotent with prior grants).
grant select on table public.faculties to authenticated;
grant insert (code, name, description, status) on table public.faculties to authenticated;
grant update (code, name, description, status) on table public.faculties to authenticated;

grant select on table public.departments to authenticated;
grant insert (faculty_id, code, name, description, status)
  on table public.departments to authenticated;
grant update (faculty_id, code, name, description, status)
  on table public.departments to authenticated;

grant select on table public.program_courses to authenticated;
grant insert (program_id, course_id, is_required, sort_order)
  on table public.program_courses to authenticated;
grant update (is_required, sort_order)
  on table public.program_courses to authenticated;
grant delete on table public.program_courses to authenticated;
