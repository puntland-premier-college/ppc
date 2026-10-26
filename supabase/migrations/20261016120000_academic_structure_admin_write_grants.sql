-- Admin write grants for public.academic_years and public.semesters.
-- Forward-only. Not applied by the Academic Management UI task — requires explicit approval.
--
-- Context:
--   RLS already has academic_years_admin_* and semesters_admin_* (is_admin()).
--   Authenticated currently has SELECT only (learning_path grants).
--   Without INSERT/UPDATE, PostgREST returns privilege_deny before RLS.
--
-- Out of scope: anon, DELETE, finance, course_offerings writes.

grant insert (program_id, name, year_number, status)
  on table public.academic_years
  to authenticated;

grant update (program_id, name, year_number, status)
  on table public.academic_years
  to authenticated;

grant insert (academic_year_id, name, semester_number, status)
  on table public.semesters
  to authenticated;

grant update (academic_year_id, name, semester_number, status)
  on table public.semesters
  to authenticated;
