-- PPC Course catalog enrichment + private thumbnail storage.
-- Forward-only. Requires explicit approval before Cloud apply.
--
-- Adds nullable catalog columns on public.courses (preserves existing rows).
-- Does not rename/drop existing columns. Does not add program ownership to courses.
-- Curriculum assignment remains public.program_courses.
--
-- Thumbnail objects live under courses/{course_id}/thumbnail/... in private
-- bucket ppc-storage (same bucket as Assignment V1; no new bucket).
-- Assignment V1 storage policies are not modified.

-- ---------------------------------------------------------------------------
-- 1. Catalog columns
-- ---------------------------------------------------------------------------
alter table public.courses
  add column if not exists short_description text,
  add column if not exists thumbnail_path text,
  add column if not exists level text,
  add column if not exists course_type text,
  add column if not exists language text,
  add column if not exists duration_weeks integer;

alter table public.courses
  drop constraint if exists courses_level_check;
alter table public.courses
  add constraint courses_level_check
  check (
    level is null
    or level in ('year_1', 'year_2', 'year_3', 'year_4')
  );

alter table public.courses
  drop constraint if exists courses_course_type_check;
alter table public.courses
  add constraint courses_course_type_check
  check (
    course_type is null
    or course_type in ('core', 'elective')
  );

alter table public.courses
  drop constraint if exists courses_duration_weeks_check;
alter table public.courses
  add constraint courses_duration_weeks_check
  check (
    duration_weeks is null
    or duration_weeks > 0
  );

alter table public.courses
  drop constraint if exists courses_short_description_len;
alter table public.courses
  add constraint courses_short_description_len
  check (
    short_description is null
    or char_length(trim(short_description)) <= 500
  );

comment on column public.courses.short_description is
  'Optional short blurb for lists/cards; description remains the full text.';
comment on column public.courses.thumbnail_path is
  'Object path inside private bucket ppc-storage (courses/{course_id}/thumbnail/...).';
comment on column public.courses.level is
  'Catalog year level: year_1..year_4.';
comment on column public.courses.course_type is
  'Catalog type core|elective (curriculum Required/Optional stays on program_courses).';
comment on column public.courses.language is
  'Language of instruction (free text, e.g. English, Somali).';
comment on column public.courses.duration_weeks is
  'Optional planned duration in weeks.';

create index if not exists courses_level_idx on public.courses (level);
create index if not exists courses_course_type_idx on public.courses (course_type);
create index if not exists courses_status_idx on public.courses (status);

-- ---------------------------------------------------------------------------
-- 2. Column grants (RLS admin policies already cover insert/update)
-- ---------------------------------------------------------------------------
grant insert (
  short_description,
  thumbnail_path,
  level,
  course_type,
  language,
  duration_weeks
) on table public.courses to authenticated;

grant update (
  short_description,
  thumbnail_path,
  level,
  course_type,
  language,
  duration_weeks
) on table public.courses to authenticated;

-- ---------------------------------------------------------------------------
-- 3. Thumbnail path helpers (reuse public.try_parse_uuid from Assignment V1)
-- ---------------------------------------------------------------------------
-- Path shape: courses/{course_id}/thumbnail/{file}
-- SECURITY DEFINER status check avoids relying solely on invoker courses RLS
-- when evaluating storage.objects policies.

create or replace function public.course_thumbnail_path_course_id(p_object_name text)
returns uuid
language sql
immutable
security invoker
set search_path to public, pg_temp
as $$
  select case
    when p_object_name is null then null
    when (storage.foldername(p_object_name))[1] is distinct from 'courses' then null
    when (storage.foldername(p_object_name))[3] is distinct from 'thumbnail' then null
    else public.try_parse_uuid((storage.foldername(p_object_name))[2])
  end;
$$;

comment on function public.course_thumbnail_path_course_id(text) is
  'Parses and validates course UUID from courses/{course_id}/thumbnail/... storage paths; null when malformed.';

revoke all on function public.course_thumbnail_path_course_id(text) from public;
revoke all on function public.course_thumbnail_path_course_id(text) from anon;
grant execute on function public.course_thumbnail_path_course_id(text)
  to authenticated, service_role;

create or replace function public.course_is_active_for_thumbnail(p_course_id uuid)
returns boolean
language sql
stable
security definer
set search_path to public, pg_temp
as $$
  select exists (
    select 1
    from public.courses c
    where c.id = p_course_id
      and c.status = 'active'
  );
$$;

comment on function public.course_is_active_for_thumbnail(uuid) is
  'True when the course exists and status is active. SECURITY DEFINER for storage thumbnail SELECT checks.';

revoke all on function public.course_is_active_for_thumbnail(uuid) from public;
revoke all on function public.course_is_active_for_thumbnail(uuid) from anon;
grant execute on function public.course_is_active_for_thumbnail(uuid)
  to authenticated, service_role;

-- ---------------------------------------------------------------------------
-- 4. Storage policies for course thumbnails only (ppc-storage / courses/.../thumbnail/...)
-- ---------------------------------------------------------------------------
-- Keep bucket private. Do not broaden SELECT to assignments/* or other prefixes.
-- No anon policies. No student/instructor INSERT/UPDATE/DELETE.

update storage.buckets
set public = false
where id = 'ppc-storage';

drop policy if exists courses_storage_thumbnails_select_admin on storage.objects;
create policy courses_storage_thumbnails_select_admin
  on storage.objects
  for select
  to authenticated
  using (
    bucket_id = 'ppc-storage'
    and public.is_admin()
    and public.course_thumbnail_path_course_id(name) is not null
  );

drop policy if exists courses_storage_thumbnails_insert_admin on storage.objects;
create policy courses_storage_thumbnails_insert_admin
  on storage.objects
  for insert
  to authenticated
  with check (
    bucket_id = 'ppc-storage'
    and public.is_admin()
    and public.course_thumbnail_path_course_id(name) is not null
  );

drop policy if exists courses_storage_thumbnails_update_admin on storage.objects;
create policy courses_storage_thumbnails_update_admin
  on storage.objects
  for update
  to authenticated
  using (
    bucket_id = 'ppc-storage'
    and public.is_admin()
    and public.course_thumbnail_path_course_id(name) is not null
  )
  with check (
    bucket_id = 'ppc-storage'
    and public.is_admin()
    and public.course_thumbnail_path_course_id(name) is not null
  );

drop policy if exists courses_storage_thumbnails_delete_admin on storage.objects;
create policy courses_storage_thumbnails_delete_admin
  on storage.objects
  for delete
  to authenticated
  using (
    bucket_id = 'ppc-storage'
    and public.is_admin()
    and public.course_thumbnail_path_course_id(name) is not null
  );

-- Authenticated students/instructors: SELECT active-course thumbnails only.
drop policy if exists courses_storage_thumbnails_select_learner on storage.objects;
create policy courses_storage_thumbnails_select_learner
  on storage.objects
  for select
  to authenticated
  using (
    bucket_id = 'ppc-storage'
    and (public.is_student() or public.is_instructor())
    and public.course_thumbnail_path_course_id(name) is not null
    and public.course_is_active_for_thumbnail(
      public.course_thumbnail_path_course_id(name)
    )
  );
