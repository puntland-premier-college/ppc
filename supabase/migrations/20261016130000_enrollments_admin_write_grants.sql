-- Admin write grants for public.enrollments.
-- Forward-only. Not applied by the Enrollment UI task — requires explicit approval.
--
-- Context:
--   RLS already has enrollments_admin_insert / enrollments_admin_update (is_admin()).
--   Authenticated currently has SELECT only (learning_path grants).
--   Without INSERT/UPDATE, PostgREST returns privilege_deny before RLS.
--
-- Out of scope: anon, DELETE, course_enrollments writes, finance.

grant insert (
  student_id,
  program_id,
  academic_year_id,
  semester_id,
  status,
  enrollment_date,
  completed_at
)
  on table public.enrollments
  to authenticated;

grant update (
  program_id,
  academic_year_id,
  semester_id,
  status,
  enrollment_date,
  completed_at
)
  on table public.enrollments
  to authenticated;
