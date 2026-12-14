-- Lesson material file uploads ("Add content" → PDF or document → Upload a file).
--
-- Files live in private bucket ppc-storage under
--   learning/{course_id}/{lesson_id}/{timestamp}-{file name}
-- and lesson_materials.file_url stores 'storage:' || that path. Readers get short-lived
-- signed URLs from the app; the bucket stays private.
--
-- INSERT: admins, or the instructor who can manage the course (instructor_can_manage_course).
-- SELECT: the same staff, and students enrolled in the course once the lesson is published.
-- No UPDATE / DELETE policies (the app never overwrites or deletes uploaded files).
-- Forward-only; touches only policies with the learning_materials_storage_ prefix.

-- Course id of a learning/{course_id}/{lesson_id}/{file} path, only when that lesson
-- really belongs to that course. Null for anything malformed.
create or replace function public.learning_material_path_course_id(p_object_name text)
returns uuid
language sql
stable
security definer
set search_path to public, pg_temp
as $$
  select cm.course_id
    from public.lessons l
    join public.course_modules cm on cm.id = l.module_id
   where p_object_name is not null
     and (storage.foldername(p_object_name))[1] = 'learning'
     and array_length(storage.foldername(p_object_name), 1) = 3
     and l.id = public.try_parse_uuid((storage.foldername(p_object_name))[3])
     and cm.course_id = public.try_parse_uuid((storage.foldername(p_object_name))[2]);
$$;

comment on function public.learning_material_path_course_id(text) is
  'Course uuid for a learning/{course_id}/{lesson_id}/... storage path when the lesson belongs to that course; otherwise null.';

revoke all on function public.learning_material_path_course_id(text) from public;
revoke all on function public.learning_material_path_course_id(text) from anon;
grant execute on function public.learning_material_path_course_id(text) to authenticated, service_role;

-- True when the lesson in a learning/... path is published (students only read published lessons).
create or replace function public.learning_material_path_lesson_published(p_object_name text)
returns boolean
language sql
stable
security definer
set search_path to public, pg_temp
as $$
  select coalesce((
    select l.is_published
      from public.lessons l
     where p_object_name is not null
       and (storage.foldername(p_object_name))[1] = 'learning'
       and l.id = public.try_parse_uuid((storage.foldername(p_object_name))[3])
  ), false);
$$;

comment on function public.learning_material_path_lesson_published(text) is
  'True when the lesson named in a learning/{course_id}/{lesson_id}/... storage path is published.';

revoke all on function public.learning_material_path_lesson_published(text) from public;
revoke all on function public.learning_material_path_lesson_published(text) from anon;
grant execute on function public.learning_material_path_lesson_published(text) to authenticated, service_role;

-- Keep the bucket private.
update storage.buckets
set public = false
where id = 'ppc-storage'
  and public is distinct from false;

drop policy if exists learning_materials_storage_insert_staff on storage.objects;
create policy learning_materials_storage_insert_staff
  on storage.objects
  for insert
  to authenticated
  with check (
    bucket_id = 'ppc-storage'
    and (storage.foldername(name))[1] = 'learning'
    and public.learning_material_path_course_id(name) is not null
    and (
      public.is_admin()
      or (
        public.is_instructor()
        and public.instructor_can_manage_course(public.learning_material_path_course_id(name))
      )
    )
  );

drop policy if exists learning_materials_storage_select_staff on storage.objects;
create policy learning_materials_storage_select_staff
  on storage.objects
  for select
  to authenticated
  using (
    bucket_id = 'ppc-storage'
    and (storage.foldername(name))[1] = 'learning'
    and public.learning_material_path_course_id(name) is not null
    and (
      public.is_admin()
      or (
        public.is_instructor()
        and public.instructor_can_manage_course(public.learning_material_path_course_id(name))
      )
    )
  );

drop policy if exists learning_materials_storage_select_student on storage.objects;
create policy learning_materials_storage_select_student
  on storage.objects
  for select
  to authenticated
  using (
    bucket_id = 'ppc-storage'
    and (storage.foldername(name))[1] = 'learning'
    and public.is_student()
    and public.learning_material_path_lesson_published(name)
    and public.student_enrolled_in_course(public.learning_material_path_course_id(name))
  );
