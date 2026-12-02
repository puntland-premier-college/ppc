-- Student course pages: course covers and the teaching instructor's name.
--
-- 1. Private bucket ppc-storage is used by assignments and course thumbnails, but no
--    migration created it (it was made by hand in the cloud project). Create it when
--    missing so fresh/local databases work. Existing buckets are left untouched.
--    Students already read active-course thumbnails via
--    courses_storage_thumbnails_select_learner (20261127130000).
-- 2. Students cannot read instructor profiles. student_offering_instructors() returns
--    only the display name and academic title of instructors teaching offerings the
--    caller is enrolled in (course_enrollments enrolled/completed). Nothing else.

insert into storage.buckets (id, name, public)
values ('ppc-storage', 'ppc-storage', false)
on conflict (id) do nothing;

-- An earlier draft of this migration added a duplicate learner policy; remove it if present.
drop policy if exists courses_storage_thumbnails_select_learners on storage.objects;

create or replace function public.student_offering_instructors(p_offering_ids uuid[])
returns table (offering_id uuid, instructor_name text, academic_title text)
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select o.id, p.full_name, ip.academic_title
    from public.course_offerings o
    join public.instructor_profiles ip on ip.user_id = o.instructor_id
    join public.profiles p on p.id = ip.user_id
   where o.id = any (coalesce(p_offering_ids, '{}'::uuid[]))
     and public.is_student()
     and exists (
       select 1
         from public.course_enrollments ce
         join public.enrollments e on e.id = ce.enrollment_id
        where ce.course_offering_id = o.id
          and e.student_id = auth.uid()
          and ce.status in ('enrolled', 'completed')
     );
$$;

revoke all on function public.student_offering_instructors(uuid[]) from public, anon;
grant execute on function public.student_offering_instructors(uuid[]) to authenticated;
