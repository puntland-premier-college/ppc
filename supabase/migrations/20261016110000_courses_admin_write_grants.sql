-- Admin write grants for public.courses and public.course_offerings.
-- Forward-only. Not applied by the Courses UI task — requires explicit approval.
--
-- Context:
--   RLS already has courses_admin_insert/update and course_offerings_admin_insert/update.
--   Authenticated currently has SELECT only (learning_path grants).
--   Without INSERT/UPDATE, PostgREST returns privilege_deny before RLS.
--
-- Column-level UPDATE: course code is immutable via app; grant omits code.
-- Offerings: program/year inferred via semester; instructor_id required by schema.
--
-- Out of scope: anon, DELETE, finance, module/lesson structure writes.

grant insert (code, title, description, credits, status)
  on table public.courses
  to authenticated;

grant update (title, description, credits, status)
  on table public.courses
  to authenticated;

grant insert (course_id, semester_id, instructor_id, status)
  on table public.course_offerings
  to authenticated;

grant update (semester_id, instructor_id, status)
  on table public.course_offerings
  to authenticated;
