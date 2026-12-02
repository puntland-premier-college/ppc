-- PPC Instructor Registration V1
-- Multi-step admin registration for instructors, mirroring student admission:
--   instructor_admission_records   (draft → registered; full HR intake snapshot)
--   instructor_admission_documents (metadata; objects in private bucket instructor-documents)
--   instructor_profiles            (+ live employment columns)
--
-- Forward-only. Admin-only writes via RLS. Registered records keep their
-- instructor link and required documents. Storage path:
--   instructor/{admission_id}/{document_type}/{filename}

-- ---------------------------------------------------------------------------
-- 1. Live employment fields on instructor_profiles
-- ---------------------------------------------------------------------------
alter table public.instructor_profiles
  add column if not exists academic_title text
    check (academic_title is null or academic_title in (
      'teaching_assistant', 'lecturer', 'senior_lecturer',
      'assistant_professor', 'associate_professor', 'professor'
    )),
  add column if not exists employment_type text
    check (employment_type is null or employment_type in (
      'full_time', 'part_time', 'visiting', 'contract'
    )),
  add column if not exists faculty_id uuid references public.faculties (id) on delete restrict,
  add column if not exists department_id uuid references public.departments (id) on delete restrict,
  add column if not exists employment_start_date date,
  add column if not exists contract_end_date date,
  add column if not exists highest_degree text
    check (highest_degree is null or highest_degree in (
      'diploma', 'bachelor', 'master', 'phd', 'other'
    ));

do $$
begin
  if not exists (
    select 1 from pg_constraint where conname = 'instructor_profiles_contract_dates'
  ) then
    alter table public.instructor_profiles
      add constraint instructor_profiles_contract_dates check (
        contract_end_date is null
        or employment_start_date is null
        or contract_end_date >= employment_start_date
      );
  end if;
end $$;

-- ---------------------------------------------------------------------------
-- 2. Admission records
-- ---------------------------------------------------------------------------
create table if not exists public.instructor_admission_records (
  id uuid primary key default gen_random_uuid(),
  status text not null default 'draft'
    check (status in ('draft', 'registered')),

  created_by uuid not null references public.profiles (id) on delete restrict,
  instructor_user_id uuid references public.profiles (id) on delete restrict,

  -- Personal
  first_name text not null default '',
  middle_name text,
  last_name text not null default '',
  gender text
    check (gender is null or gender in ('female', 'male', 'other', 'prefer_not_to_say')),
  date_of_birth date,
  place_of_birth text,
  nationality text,
  national_id text,
  marital_status text
    check (
      marital_status is null
      or marital_status in ('single', 'married', 'divorced', 'widowed', 'other')
    ),

  -- Contact
  phone text,
  whatsapp_phone text,
  email text not null default '',
  country text not null default 'Somalia',
  state_region text,
  city text,
  residential_address text,

  -- Emergency contact
  emergency_full_name text,
  emergency_relationship text,
  emergency_phone text,
  emergency_alt_phone text,
  emergency_address text,

  -- Qualifications
  highest_degree text
    check (highest_degree is null or highest_degree in (
      'diploma', 'bachelor', 'master', 'phd', 'other'
    )),
  field_of_study text,
  degree_institution text,
  degree_country text,
  degree_year integer check (degree_year is null or degree_year between 1950 and 2100),
  other_certifications text,
  teaching_languages text[] not null default '{}',

  -- Experience
  years_experience integer check (years_experience is null or years_experience between 0 and 60),
  previous_employer text,
  previous_position text,
  specialization text,
  bio text,

  -- Employment at PPC
  faculty_id uuid references public.faculties (id) on delete restrict,
  department_id uuid references public.departments (id) on delete restrict,
  academic_title text
    check (academic_title is null or academic_title in (
      'teaching_assistant', 'lecturer', 'senior_lecturer',
      'assistant_professor', 'associate_professor', 'professor'
    )),
  employment_type text
    check (employment_type is null or employment_type in (
      'full_time', 'part_time', 'visiting', 'contract'
    )),
  employment_start_date date,
  contract_end_date date,

  temporary_password_set_at timestamptz,
  registered_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),

  constraint instructor_admission_contract_dates check (
    contract_end_date is null
    or employment_start_date is null
    or contract_end_date >= employment_start_date
  ),
  -- A registered record must point at the account it created.
  constraint instructor_admission_registered_link check (
    status <> 'registered' or (instructor_user_id is not null and registered_at is not null)
  )
);

create index if not exists instructor_admission_records_status_idx
  on public.instructor_admission_records (status, updated_at desc);
create index if not exists instructor_admission_records_user_idx
  on public.instructor_admission_records (instructor_user_id);
create unique index if not exists instructor_admission_records_one_registered_per_user
  on public.instructor_admission_records (instructor_user_id)
  where status = 'registered';

drop trigger if exists instructor_admission_records_set_updated_at on public.instructor_admission_records;
create trigger instructor_admission_records_set_updated_at
  before update on public.instructor_admission_records
  for each row
  execute function public.set_updated_at();

comment on table public.instructor_admission_records is
  'Admin instructor registration intake (draft → registered). Registered rows keep their instructor link.';

-- Registered records: status and instructor link are fixed.
create or replace function public.enforce_instructor_admission_registered_fields()
returns trigger
language plpgsql
as $$
begin
  if old.status is distinct from 'registered' then
    return new;
  end if;
  if new.status is distinct from old.status
     or new.instructor_user_id is distinct from old.instructor_user_id
     or new.registered_at is distinct from old.registered_at then
    raise exception
      'registered instructor admissions cannot change status, instructor link, or registration time';
  end if;
  return new;
end;
$$;

drop trigger if exists instructor_admission_records_registered_fixed on public.instructor_admission_records;
create trigger instructor_admission_records_registered_fixed
  before update on public.instructor_admission_records
  for each row
  execute function public.enforce_instructor_admission_registered_fields();

revoke all on function public.enforce_instructor_admission_registered_fields() from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- 3. Documents
-- ---------------------------------------------------------------------------
create table if not exists public.instructor_admission_documents (
  id uuid primary key default gen_random_uuid(),
  admission_id uuid not null
    references public.instructor_admission_records (id) on delete restrict,
  document_type text not null
    check (document_type in (
      'photo', 'national_id', 'cv', 'degree_certificate', 'transcript', 'other'
    )),
  file_name text not null,
  storage_path text not null unique,
  mime_type text not null
    check (mime_type in ('application/pdf', 'image/jpeg', 'image/png', 'image/webp')),
  byte_size integer not null check (byte_size > 0 and byte_size <= 10485760),
  uploaded_by uuid not null references public.profiles (id) on delete restrict,
  created_at timestamptz not null default now(),
  constraint instructor_admission_documents_path_shape check (
    storage_path ~* '^instructor/[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}/[a-z_]+/.+'
  )
);

create unique index if not exists instructor_admission_documents_type_ux
  on public.instructor_admission_documents (admission_id, document_type)
  where document_type <> 'other';
create index if not exists instructor_admission_documents_admission_idx
  on public.instructor_admission_documents (admission_id);

-- Required documents must exist when (or while) a record is registered.
create or replace function public.enforce_instructor_admission_documents()
returns trigger
language plpgsql
as $$
declare
  missing text[];
begin
  if new.status is distinct from 'registered' then
    return new;
  end if;
  select array_agg(required)
  into missing
  from unnest(array['photo', 'national_id', 'cv', 'degree_certificate']) as required
  where not exists (
    select 1 from public.instructor_admission_documents d
    where d.admission_id = new.id and d.document_type = required
  );
  if missing is not null then
    raise exception 'registered instructor admissions require documents: %', array_to_string(missing, ', ');
  end if;
  return new;
end;
$$;

drop trigger if exists instructor_admission_records_require_documents on public.instructor_admission_records;
create trigger instructor_admission_records_require_documents
  before insert or update on public.instructor_admission_records
  for each row
  execute function public.enforce_instructor_admission_documents();

revoke all on function public.enforce_instructor_admission_documents() from public, anon, authenticated;

-- Required documents cannot be deleted once the record is registered.
create or replace function public.enforce_instructor_document_delete_guard()
returns trigger
language plpgsql
as $$
declare
  v_status text;
begin
  select r.status into v_status
  from public.instructor_admission_records r
  where r.id = old.admission_id;

  if v_status = 'registered'
     and old.document_type in ('photo', 'national_id', 'cv', 'degree_certificate') then
    raise exception 'required instructor documents cannot be deleted after registration';
  end if;
  return old;
end;
$$;

drop trigger if exists instructor_admission_documents_delete_guard on public.instructor_admission_documents;
create trigger instructor_admission_documents_delete_guard
  before delete on public.instructor_admission_documents
  for each row
  execute function public.enforce_instructor_document_delete_guard();

revoke all on function public.enforce_instructor_document_delete_guard() from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- 4. RLS + grants (admins write; a registered instructor may read their own)
-- ---------------------------------------------------------------------------
alter table public.instructor_admission_records enable row level security;
alter table public.instructor_admission_documents enable row level security;

revoke all on table public.instructor_admission_records from public, anon;
revoke all on table public.instructor_admission_documents from public, anon;
grant select, insert, update, delete on table public.instructor_admission_records to authenticated;
grant select, insert, update, delete on table public.instructor_admission_documents to authenticated;
grant all on table public.instructor_admission_records to service_role;
grant all on table public.instructor_admission_documents to service_role;

drop policy if exists instructor_admission_records_admin_select on public.instructor_admission_records;
drop policy if exists instructor_admission_records_admin_insert on public.instructor_admission_records;
drop policy if exists instructor_admission_records_admin_update on public.instructor_admission_records;
drop policy if exists instructor_admission_records_admin_delete on public.instructor_admission_records;
drop policy if exists instructor_admission_records_select_own on public.instructor_admission_records;

create policy instructor_admission_records_admin_select
  on public.instructor_admission_records for select to authenticated
  using (public.is_admin());
create policy instructor_admission_records_admin_insert
  on public.instructor_admission_records for insert to authenticated
  with check (public.is_admin() and status = 'draft');
create policy instructor_admission_records_admin_update
  on public.instructor_admission_records for update to authenticated
  using (public.is_admin())
  with check (public.is_admin());
create policy instructor_admission_records_admin_delete
  on public.instructor_admission_records for delete to authenticated
  using (public.is_admin() and status = 'draft');
create policy instructor_admission_records_select_own
  on public.instructor_admission_records for select to authenticated
  using (instructor_user_id = auth.uid() and status = 'registered');

drop policy if exists instructor_admission_documents_admin_select on public.instructor_admission_documents;
drop policy if exists instructor_admission_documents_admin_insert on public.instructor_admission_documents;
drop policy if exists instructor_admission_documents_admin_delete on public.instructor_admission_documents;
drop policy if exists instructor_admission_documents_select_own on public.instructor_admission_documents;

create policy instructor_admission_documents_admin_select
  on public.instructor_admission_documents for select to authenticated
  using (public.is_admin());
create policy instructor_admission_documents_admin_insert
  on public.instructor_admission_documents for insert to authenticated
  with check (
    public.is_admin()
    and exists (
      select 1 from public.instructor_admission_records r
      where r.id = admission_id and r.status = 'draft'
    )
  );
-- Deletes are drafts-only here; the trigger above also protects required docs.
create policy instructor_admission_documents_admin_delete
  on public.instructor_admission_documents for delete to authenticated
  using (
    public.is_admin()
    and exists (
      select 1 from public.instructor_admission_records r
      where r.id = admission_id and r.status = 'draft'
    )
  );
create policy instructor_admission_documents_select_own
  on public.instructor_admission_documents for select to authenticated
  using (
    exists (
      select 1 from public.instructor_admission_records r
      where r.id = admission_id
        and r.instructor_user_id = auth.uid()
        and r.status = 'registered'
    )
  );

-- ---------------------------------------------------------------------------
-- 5. Private storage bucket + policies
-- ---------------------------------------------------------------------------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'instructor-documents',
  'instructor-documents',
  false,
  10485760,
  array['application/pdf', 'image/jpeg', 'image/png', 'image/webp']
)
on conflict (id) do nothing;

update storage.buckets set public = false
where id = 'instructor-documents' and public is distinct from false;

drop policy if exists instructor_storage_admin_select on storage.objects;
drop policy if exists instructor_storage_admin_insert on storage.objects;
drop policy if exists instructor_storage_admin_delete on storage.objects;
drop policy if exists instructor_storage_own_select on storage.objects;

create policy instructor_storage_admin_select
  on storage.objects for select to authenticated
  using (bucket_id = 'instructor-documents' and public.is_admin());

create policy instructor_storage_admin_insert
  on storage.objects for insert to authenticated
  with check (
    bucket_id = 'instructor-documents'
    and public.is_admin()
    and (storage.foldername(name))[1] = 'instructor'
    and exists (
      select 1 from public.instructor_admission_records r
      where r.id = public.try_parse_uuid((storage.foldername(name))[2])
        and r.status = 'draft'
    )
  );

create policy instructor_storage_admin_delete
  on storage.objects for delete to authenticated
  using (
    bucket_id = 'instructor-documents'
    and public.is_admin()
    and (storage.foldername(name))[1] = 'instructor'
    and exists (
      select 1 from public.instructor_admission_records r
      where r.id = public.try_parse_uuid((storage.foldername(name))[2])
        and r.status = 'draft'
    )
  );

create policy instructor_storage_own_select
  on storage.objects for select to authenticated
  using (
    bucket_id = 'instructor-documents'
    and (storage.foldername(name))[1] = 'instructor'
    and exists (
      select 1 from public.instructor_admission_records r
      where r.id = public.try_parse_uuid((storage.foldername(name))[2])
        and r.instructor_user_id = auth.uid()
        and r.status = 'registered'
    )
  );
