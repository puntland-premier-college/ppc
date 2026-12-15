-- Students enrolled in a program+semester must see that semester's courses.
--
-- The app links them automatically (lib/admin/course-enrollment-sync.ts): when a student is
-- registered/enrolled, and when a course offering is opened, it inserts course_enrollments rows
-- for the same program + semester. RLS has allowed admins to insert/update course_enrollments
-- since the enrollment RLS phase, but the authenticated role never got the table privileges in
-- a migration (they lived only in tests/security/fixtures/apply-local-test-grants.sql). On a
-- fresh project every sync failed with "permission denied", so students saw
-- "Continue learning (unavailable)".
--
-- 1. Grant exactly what the sync uses: INSERT and UPDATE. Policies are unchanged and still limit
--    writes to is_admin(). No DELETE, no anon.
-- 2. Backfill the links the failed syncs should have made: every active program enrollment with a
--    semester gets every active offering of the same program + semester (short courses skipped,
--    as in the sync). Existing rows are left as they are.
-- Idempotent.

grant insert, update on table public.course_enrollments to authenticated;

insert into public.course_enrollments (enrollment_id, course_offering_id, status)
select e.id, o.id, 'enrolled'
from public.enrollments e
join public.programs p on p.id = e.program_id
join public.course_offerings o
  on o.program_id = e.program_id
 and o.semester_id = e.semester_id
where e.status = 'active'
  and e.semester_id is not null
  and o.status = 'active'
  and p.program_type <> 'short_course'
on conflict (enrollment_id, course_offering_id) do nothing;
