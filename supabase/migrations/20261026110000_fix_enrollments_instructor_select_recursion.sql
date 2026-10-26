-- Fix infinite RLS recursion that breaks instructor course_enrollments SELECT.
--
-- Root cause:
--   enrollments_instructor_select EXISTS subquery reads course_enrollments
--   under invoker RLS.
--   course_enrollments_select_own EXISTS subquery reads enrollments.
--   Together these form a cycle (42P17) for authenticated instructors, so
--   even `select count(*) from course_enrollments` fails.
--
-- Fix:
--   Evaluate the enrollments instructor check via SECURITY DEFINER helper
--   (same pattern as instructor_teaches_student), bypassing invoker RLS
--   inside the helper while still gating on auth.uid().

create or replace function public.instructor_teaches_enrollment(p_enrollment_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.course_enrollments ce
    join public.course_offerings co on co.id = ce.course_offering_id
    where ce.enrollment_id = p_enrollment_id
      and co.instructor_id = auth.uid()
      and ce.status in ('enrolled', 'completed')
  );
$$;

comment on function public.instructor_teaches_enrollment(uuid) is
  'True when auth.uid() instructs an offering that includes the enrollment. SECURITY DEFINER avoids enrollments↔course_enrollments RLS recursion.';

revoke all on function public.instructor_teaches_enrollment(uuid) from public;
revoke all on function public.instructor_teaches_enrollment(uuid) from anon;
grant execute on function public.instructor_teaches_enrollment(uuid) to authenticated, service_role;

drop policy if exists enrollments_instructor_select on public.enrollments;

create policy enrollments_instructor_select
  on public.enrollments
  for select
  to authenticated
  using (
    public.is_instructor()
    and public.instructor_teaches_enrollment(id)
  );
