-- Instructor roster SELECT: identity + parent enrollments for students
-- enrolled in the instructor's course offerings.
-- Does not grant write access. Does not broaden lesson_progress access yet.

-- ---------------------------------------------------------------------------
-- Helper: signed-in instructor teaches this student via a course enrollment
-- ---------------------------------------------------------------------------
create or replace function public.instructor_teaches_student(p_student_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.course_enrollments ce
    join public.enrollments e on e.id = ce.enrollment_id
    join public.course_offerings co on co.id = ce.course_offering_id
    where e.student_id = p_student_id
      and co.instructor_id = auth.uid()
      and ce.status in ('enrolled', 'completed')
  );
$$;

comment on function public.instructor_teaches_student(uuid) is
  'True when auth.uid() instructs an offering that enrolls the given student.';

revoke all on function public.instructor_teaches_student(uuid) from public;
revoke all on function public.instructor_teaches_student(uuid) from anon;
grant execute on function public.instructor_teaches_student(uuid) to authenticated, service_role;

-- ---------------------------------------------------------------------------
-- enrollments: instructor can read parent rows tied to their offerings
-- ---------------------------------------------------------------------------
create policy enrollments_instructor_select
  on public.enrollments
  for select
  to authenticated
  using (
    public.is_instructor()
    and exists (
      select 1
      from public.course_enrollments ce
      join public.course_offerings co on co.id = ce.course_offering_id
      where ce.enrollment_id = enrollments.id
        and co.instructor_id = auth.uid()
        and ce.status in ('enrolled', 'completed')
    )
  );

-- ---------------------------------------------------------------------------
-- student_profiles / profiles: roster identity for taught students
-- ---------------------------------------------------------------------------
create policy student_profiles_instructor_select
  on public.student_profiles
  for select
  to authenticated
  using (
    public.is_instructor()
    and public.instructor_teaches_student(user_id)
  );

create policy profiles_instructor_select
  on public.profiles
  for select
  to authenticated
  using (
    public.is_instructor()
    and public.instructor_teaches_student(id)
  );
