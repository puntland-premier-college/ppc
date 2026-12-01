-- PPC Admin Student Admission & Registration (forward-only, hardened).
-- DO NOT apply without explicit approval.
--
-- Extends profiles for gender / contact / must_change_password.
-- Creates admission_records + admission_documents compatible with GLOBAL academic_years.
-- Reuses private storage bucket admission-documents (may already exist from V1 residual).
-- Does NOT revive Admissions V1 tables or program-scoped academic year FKs.
-- Does NOT modify allocate_next_student_number / student_number_counters.
--
-- Security notes (hardened):
-- - No authenticated-callable RPC to clear must_change_password.
-- - Non-admins cannot change id, status, or must_change_password (trigger).
-- - must_change_password column UPDATE is revoked from authenticated.
-- - Bucket upsert never overwrites size/mime settings; only forces private.
-- - Composite FKs enforce Faculty→Department→Program and semester/year.

-- ---------------------------------------------------------------------------
-- 1. profiles extensions
-- ---------------------------------------------------------------------------
alter table public.profiles
  add column if not exists middle_name text,
  add column if not exists gender text
    check (gender is null or gender in ('female', 'male', 'other', 'prefer_not_to_say')),
  add column if not exists place_of_birth text,
  add column if not exists nationality text,
  add column if not exists national_id text,
  add column if not exists marital_status text
    check (
      marital_status is null
      or marital_status in ('single', 'married', 'divorced', 'widowed', 'other')
    ),
  add column if not exists whatsapp_phone text,
  add column if not exists state_region text,
  add column if not exists residential_address text,
  add column if not exists must_change_password boolean not null default false;

comment on column public.profiles.must_change_password is
  'When true, student portal access is blocked until password is updated via trusted server path.';

-- Safe self-service / admin identity fields only.
-- Intentionally omits: status (already granted by prior migration; non-admin
-- changes blocked by enforce_profile_immutable_identity_fields),
-- must_change_password (service_role / privileged server only),
-- email, id, avatar_url, timestamps.
grant update (
  full_name,
  phone,
  city,
  country,
  date_of_birth,
  middle_name,
  gender,
  place_of_birth,
  nationality,
  national_id,
  marital_status,
  whatsapp_phone,
  state_region,
  residential_address
) on table public.profiles to authenticated;

-- Defense in depth: authenticated must never UPDATE the first-login flag.
revoke update (must_change_password) on table public.profiles from authenticated;
revoke update (must_change_password) on table public.profiles from anon;

-- ---------------------------------------------------------------------------
-- 1b. Harden immutable identity trigger (status + must_change_password)
-- ---------------------------------------------------------------------------
create or replace function public.enforce_profile_immutable_identity_fields()
returns trigger
language plpgsql
as $$
begin
  -- Admin portal sessions: is_admin() reads user_roles for auth.uid().
  -- Existing admin (auth user with role admin) continues to pass here.
  if public.is_admin() then
    return new;
  end if;

  -- Privileged server client (supabase-js service role key).
  -- PostgREST SET ROLE service_role from the verified JWT, so current_user
  -- is the database role service_role. is_admin() is FALSE here because the
  -- service-role JWT has no sub / auth.uid() is null.
  -- authenticated cannot SET ROLE service_role (not a member). A client
  -- body, user_metadata.role, or set_config on request.jwt.claim.role does
  -- not change current_user.
  if current_user = 'service_role' then
    return new;
  end if;

  if new.id is distinct from old.id
     or new.status is distinct from old.status
     or new.must_change_password is distinct from old.must_change_password then
    raise exception
      'non-admin users cannot change profiles.id, profiles.status, or profiles.must_change_password';
  end if;

  return new;
end;
$$;

comment on function public.enforce_profile_immutable_identity_fields() is
  'Blocks non-admin changes to profiles.id, status, and must_change_password. Pass-through for is_admin() and for current_user = service_role (verified DB role, not a client field).';

-- Ensure the trigger is attached (replacing the function alone does not create it).
-- Cloud already has this trigger; recreate for idempotency and correct binding.
drop trigger if exists profiles_enforce_immutable_identity_fields on public.profiles;
create trigger profiles_enforce_immutable_identity_fields
  before update on public.profiles
  for each row
  execute function public.enforce_profile_immutable_identity_fields();

-- Remove any prior authenticated-callable clear RPC (if a draft of this migration
-- created it). Clearing is done only by privileged server code after Auth password update.
drop function if exists public.clear_own_must_change_password();

-- ---------------------------------------------------------------------------
-- 2. Composite uniqueness for academic hierarchy FKs
-- ---------------------------------------------------------------------------
-- Enables admission_records to require department∈faculty and program∈department.
do $$
begin
  if not exists (
    select 1 from pg_constraint
    where conname = 'departments_id_faculty_id_key'
  ) then
    alter table public.departments
      add constraint departments_id_faculty_id_key unique (id, faculty_id);
  end if;

  if not exists (
    select 1 from pg_constraint
    where conname = 'programs_id_department_id_key'
  ) then
    -- Only rows with a department can participate; null department_id is allowed
    -- on programs historically, but UNIQUE (id, department_id) still works in PG
    -- (nulls are distinct). Admission registered rows require non-null department.
    alter table public.programs
      add constraint programs_id_department_id_key unique (id, department_id);
  end if;

  -- Supports composite FK: admission (enrollment_id, student_user_id)
  -- → enrollments (id, student_id). Real enrollments.student_id column.
  if not exists (
    select 1 from pg_constraint
    where conname = 'enrollments_id_student_id_key'
  ) then
    alter table public.enrollments
      add constraint enrollments_id_student_id_key unique (id, student_id);
  end if;
end $$;

-- ---------------------------------------------------------------------------
-- 3. admission_records (admin now; online later)
-- ---------------------------------------------------------------------------
create table if not exists public.admission_records (
  id uuid primary key default gen_random_uuid(),

  source text not null default 'admin'
    check (source in ('admin', 'online')),
  status text not null default 'draft'
    check (status in (
      'draft',
      'submitted',
      'under_review',
      'accepted',
      'rejected',
      'registered'
    )),

  created_by uuid not null references public.profiles (id) on delete restrict,
  student_user_id uuid references public.profiles (id) on delete restrict,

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

  -- Guardian (nullable when self_responsible)
  self_responsible boolean not null default false,
  guardian_full_name text,
  guardian_relationship text,
  guardian_phone text,
  guardian_alt_phone text,
  guardian_email text,
  guardian_occupation text,
  guardian_address text,

  -- Emergency
  emergency_full_name text,
  emergency_relationship text,
  emergency_phone text,
  emergency_alt_phone text,
  emergency_address text,

  -- Previous education
  highest_education_level text,
  previous_school text,
  previous_school_country text,
  previous_school_city text,
  qualification_obtained text,
  graduation_year integer
    check (graduation_year is null or (graduation_year >= 1950 and graduation_year <= 2100)),

  -- Transfer (optional)
  is_transfer boolean not null default false,
  transfer_previous_institution text,
  transfer_previous_program text,
  transfer_previous_student_id text,
  transfer_notes text,

  -- Admission / program
  admission_date date,
  admission_type text
    check (admission_type is null or admission_type in ('new', 'transfer')),
  study_level text
    check (study_level is null or study_level in ('bachelor', 'diploma')),
  faculty_id uuid references public.faculties (id) on delete restrict,
  department_id uuid,
  program_id uuid,
  academic_year_id uuid references public.academic_years (id) on delete restrict,
  semester_id uuid,

  enrollment_id uuid references public.enrollments (id) on delete restrict,

  temporary_password_set_at timestamptz,
  registered_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),

  constraint admission_records_semester_requires_year check (
    semester_id is null or academic_year_id is not null
  ),

  -- Hierarchy integrity (NULLs skip FK checks → drafts may be incomplete)
  constraint admission_records_department_faculty_fkey
    foreign key (department_id, faculty_id)
    references public.departments (id, faculty_id)
    on delete restrict,

  constraint admission_records_program_department_fkey
    foreign key (program_id, department_id)
    references public.programs (id, department_id)
    on delete restrict,

  constraint admission_records_semester_year_fkey
    foreign key (semester_id, academic_year_id)
    references public.semesters (id, academic_year_id)
    on delete restrict,

  -- Linked enrollment must belong to the same student (enrollments.student_id).
  constraint admission_records_enrollment_student_fkey
    foreign key (enrollment_id, student_user_id)
    references public.enrollments (id, student_id)
    on delete restrict,

  -- Authoritative transfer flag must match admission_type.
  -- Drafts may omit admission_type only while is_transfer is false.
  constraint admission_records_transfer_consistent check (
    (admission_type is null and is_transfer = false)
    or (admission_type = 'new' and is_transfer = false)
    or (admission_type = 'transfer' and is_transfer = true)
  ),

  -- Registered rows must be complete (drafts may be incomplete)
  constraint admission_records_registered_complete check (
    status <> 'registered'
    or (
      student_user_id is not null
      and enrollment_id is not null
      and coalesce(trim(first_name), '') <> ''
      and coalesce(trim(last_name), '') <> ''
      and gender is not null
      and date_of_birth is not null
      and coalesce(trim(nationality), '') <> ''
      and coalesce(trim(phone), '') <> ''
      and coalesce(trim(email), '') <> ''
      and coalesce(trim(country), '') <> ''
      and coalesce(trim(state_region), '') <> ''
      and coalesce(trim(city), '') <> ''
      and coalesce(trim(emergency_full_name), '') <> ''
      and coalesce(trim(emergency_relationship), '') <> ''
      and coalesce(trim(emergency_phone), '') <> ''
      and coalesce(trim(highest_education_level), '') <> ''
      and coalesce(trim(previous_school), '') <> ''
      and coalesce(trim(qualification_obtained), '') <> ''
      and graduation_year is not null
      and admission_date is not null
      and admission_type is not null
      and study_level is not null
      and faculty_id is not null
      and department_id is not null
      and program_id is not null
      and academic_year_id is not null
      and semester_id is not null
      and (
        self_responsible = true
        or (
          coalesce(trim(guardian_full_name), '') <> ''
          and coalesce(trim(guardian_relationship), '') <> ''
          and coalesce(trim(guardian_phone), '') <> ''
        )
      )
      and (
        admission_type <> 'transfer'
        or (
          coalesce(trim(transfer_previous_institution), '') <> ''
          and coalesce(trim(transfer_previous_program), '') <> ''
        )
      )
    )
  ),

  constraint admission_records_guardian_when_required check (
    self_responsible = true
    or (
      coalesce(trim(guardian_full_name), '') <> ''
      and coalesce(trim(guardian_relationship), '') <> ''
      and coalesce(trim(guardian_phone), '') <> ''
    )
    or status = 'draft'
  )
);

create index if not exists admission_records_created_by_idx
  on public.admission_records (created_by);
create index if not exists admission_records_student_user_id_idx
  on public.admission_records (student_user_id);
create index if not exists admission_records_status_idx
  on public.admission_records (status);
create index if not exists admission_records_email_idx
  on public.admission_records (lower(email));
create index if not exists admission_records_program_id_idx
  on public.admission_records (program_id);

-- At most one non-terminal admission per student user (when linked).
create unique index if not exists admission_records_student_open_ux
  on public.admission_records (student_user_id)
  where student_user_id is not null
    and status in ('draft', 'submitted', 'under_review', 'accepted');

drop trigger if exists admission_records_set_updated_at on public.admission_records;
create trigger admission_records_set_updated_at
  before update on public.admission_records
  for each row
  execute function public.set_updated_at();

comment on table public.admission_records is
  'Admin (and future online) student admission records. Compatible with global academic_years. Registered rows enforce complete required fields.';

-- ---------------------------------------------------------------------------
-- 3b. Registered admission field immutability + required documents
-- ---------------------------------------------------------------------------
-- Once registered, admission_type / is_transfer / placement / student link
-- cannot change without a future deliberate correction workflow.
create or replace function public.enforce_admission_registered_immutable_fields()
returns trigger
language plpgsql
as $$
begin
  if tg_op <> 'UPDATE' then
    return new;
  end if;

  if old.status is distinct from 'registered' then
    return new;
  end if;

  if new.status is distinct from old.status
     or new.admission_type is distinct from old.admission_type
     or new.is_transfer is distinct from old.is_transfer
     or new.student_user_id is distinct from old.student_user_id
     or new.enrollment_id is distinct from old.enrollment_id
     or new.faculty_id is distinct from old.faculty_id
     or new.department_id is distinct from old.department_id
     or new.program_id is distinct from old.program_id
     or new.academic_year_id is distinct from old.academic_year_id
     or new.semester_id is distinct from old.semester_id
     or new.study_level is distinct from old.study_level
     or new.admission_date is distinct from old.admission_date then
    raise exception
      'registered admissions cannot change type, transfer flag, student link, enrollment, or academic placement';
  end if;

  return new;
end;
$$;

drop trigger if exists admission_records_registered_immutable on public.admission_records;
create trigger admission_records_registered_immutable
  before update on public.admission_records
  for each row
  execute function public.enforce_admission_registered_immutable_fields();

revoke all on function public.enforce_admission_registered_immutable_fields() from public;
revoke all on function public.enforce_admission_registered_immutable_fields() from anon, authenticated;

-- Always enforce required documents whenever status is (or becomes) registered.
-- Do NOT skip when already registered — that would allow type/doc bypasses.
create or replace function public.enforce_admission_registered_documents()
returns trigger
language plpgsql
as $$
declare
  has_photo boolean;
  has_certificate boolean;
  has_transcript boolean;
  has_transfer boolean;
begin
  if new.status is distinct from 'registered' then
    return new;
  end if;

  select
    exists (
      select 1 from public.admission_documents d
      where d.admission_id = new.id and d.document_type = 'photo'
    ),
    exists (
      select 1 from public.admission_documents d
      where d.admission_id = new.id and d.document_type = 'certificate'
    ),
    exists (
      select 1 from public.admission_documents d
      where d.admission_id = new.id and d.document_type = 'transcript'
    ),
    exists (
      select 1 from public.admission_documents d
      where d.admission_id = new.id and d.document_type = 'transfer_documents'
    )
  into has_photo, has_certificate, has_transcript, has_transfer;

  if not has_photo or not has_certificate or not has_transcript then
    raise exception
      'registered admissions require photo, certificate, and transcript documents';
  end if;

  if new.admission_type = 'transfer' and not has_transfer then
    raise exception
      'transfer admissions require transfer_documents before registration';
  end if;

  return new;
end;
$$;

drop trigger if exists admission_records_require_documents on public.admission_records;
create trigger admission_records_require_documents
  before insert or update on public.admission_records
  for each row
  execute function public.enforce_admission_registered_documents();

revoke all on function public.enforce_admission_registered_documents() from public;
revoke all on function public.enforce_admission_registered_documents() from anon, authenticated;

-- ---------------------------------------------------------------------------
-- 3c. Enrollment placement must match admission (program / year / semester)
-- ---------------------------------------------------------------------------
create or replace function public.enforce_admission_enrollment_match()
returns trigger
language plpgsql
as $$
declare
  v_student_id uuid;
  v_program_id uuid;
  v_year_id uuid;
  v_semester_id uuid;
begin
  if new.enrollment_id is null then
    return new;
  end if;

  select e.student_id, e.program_id, e.academic_year_id, e.semester_id
  into v_student_id, v_program_id, v_year_id, v_semester_id
  from public.enrollments e
  where e.id = new.enrollment_id;

  if v_student_id is null then
    raise exception 'admission enrollment_id does not reference an enrollment';
  end if;

  if new.student_user_id is distinct from v_student_id then
    raise exception 'admission student_user_id must match enrollments.student_id';
  end if;

  if new.program_id is not null and new.program_id is distinct from v_program_id then
    raise exception 'admission program_id must match enrollment program_id';
  end if;

  if new.academic_year_id is not null
     and new.academic_year_id is distinct from v_year_id then
    raise exception 'admission academic_year_id must match enrollment academic_year_id';
  end if;

  if new.semester_id is not null
     and new.semester_id is distinct from v_semester_id then
    raise exception 'admission semester_id must match enrollment semester_id';
  end if;

  if new.status = 'registered' then
    if new.program_id is distinct from v_program_id
       or new.academic_year_id is distinct from v_year_id
       or new.semester_id is distinct from v_semester_id then
      raise exception
        'registered admission placement must exactly match the linked enrollment';
    end if;
  end if;

  return new;
end;
$$;

drop trigger if exists admission_records_enrollment_match on public.admission_records;
create trigger admission_records_enrollment_match
  before insert or update of enrollment_id, student_user_id, program_id,
    academic_year_id, semester_id, status
  on public.admission_records
  for each row
  execute function public.enforce_admission_enrollment_match();

revoke all on function public.enforce_admission_enrollment_match() from public;
revoke all on function public.enforce_admission_enrollment_match() from anon, authenticated;

-- ---------------------------------------------------------------------------
-- 3d. Linked enrollment placement locked after admission registration
-- ---------------------------------------------------------------------------
-- Allows status / enrollment_date / completed_at updates for academic admin.
-- Blocks student_id / program_id / academic_year_id / semester_id changes when
-- a registered admission_records row references this enrollment.
create or replace function public.enforce_enrollment_registered_admission_lock()
returns trigger
language plpgsql
as $$
begin
  if tg_op <> 'UPDATE' then
    return new;
  end if;

  if old.student_id is not distinct from new.student_id
     and old.program_id is not distinct from new.program_id
     and old.academic_year_id is not distinct from new.academic_year_id
     and old.semester_id is not distinct from new.semester_id then
    return new;
  end if;

  if exists (
    select 1
    from public.admission_records r
    where r.enrollment_id = old.id
      and r.status = 'registered'
  ) then
    raise exception
      'cannot change student_id/program/year/semester on an enrollment linked to a registered admission';
  end if;

  return new;
end;
$$;

drop trigger if exists enrollments_registered_admission_lock on public.enrollments;
create trigger enrollments_registered_admission_lock
  before update on public.enrollments
  for each row
  execute function public.enforce_enrollment_registered_admission_lock();

revoke all on function public.enforce_enrollment_registered_admission_lock() from public;
revoke all on function public.enforce_enrollment_registered_admission_lock() from anon, authenticated;

comment on function public.enforce_enrollment_registered_admission_lock() is
  'Blocks placement identity changes on enrollments referenced by registered admissions. Status transitions remain allowed.';

-- ---------------------------------------------------------------------------
-- 4. admission_documents (metadata; binaries in storage)
-- ---------------------------------------------------------------------------
create table if not exists public.admission_documents (
  id uuid primary key default gen_random_uuid(),
  admission_id uuid not null
    references public.admission_records (id) on delete restrict,
  document_type text not null
    check (document_type in (
      'photo',
      'national_id',
      'certificate',
      'transcript',
      'transfer_documents',
      'other'
    )),
  file_name text not null,
  storage_path text not null unique,
  mime_type text not null
    check (mime_type in (
      'application/pdf',
      'image/jpeg',
      'image/png',
      'image/webp'
    )),
  byte_size integer not null check (byte_size > 0 and byte_size <= 10485760),
  uploaded_by uuid not null references public.profiles (id) on delete restrict,
  created_at timestamptz not null default now(),
  -- Path: admin/{admission_id}/{document_type}/{filename}
  constraint admission_documents_storage_path_shape check (
    storage_path ~* '^admin/[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}/[a-z_]+/.+'
  )
);

-- One metadata row per document type per admission (replace workflow deletes first).
create unique index if not exists admission_documents_admission_type_ux
  on public.admission_documents (admission_id, document_type)
  where document_type <> 'other';

create index if not exists admission_documents_admission_id_idx
  on public.admission_documents (admission_id);

comment on table public.admission_documents is
  'Admission document metadata. Objects live in private bucket admission-documents. Required docs are immutable after registration.';

-- Block deletion of required evidence after registration.
-- Safe replacement is draft-only (app uploads new object, updates/replaces metadata, then deletes old object).
create or replace function public.enforce_admission_document_delete_guard()
returns trigger
language plpgsql
as $$
declare
  v_status text;
  v_admission_type text;
  v_required boolean := false;
begin
  select r.status, r.admission_type
  into v_status, v_admission_type
  from public.admission_records r
  where r.id = old.admission_id;

  if v_status is null then
    return old;
  end if;

  if v_status = 'registered' then
    if old.document_type in ('photo', 'certificate', 'transcript') then
      v_required := true;
    elsif old.document_type = 'transfer_documents'
      and v_admission_type = 'transfer' then
      v_required := true;
    end if;

    if v_required then
      raise exception
        'required admission documents cannot be deleted after registration';
    end if;
  end if;

  return old;
end;
$$;

drop trigger if exists admission_documents_delete_guard on public.admission_documents;
create trigger admission_documents_delete_guard
  before delete on public.admission_documents
  for each row
  execute function public.enforce_admission_document_delete_guard();

revoke all on function public.enforce_admission_document_delete_guard() from public;
revoke all on function public.enforce_admission_document_delete_guard() from anon, authenticated;

-- ---------------------------------------------------------------------------
-- 5. RLS + grants (admin-focused; students may read own registered record)
-- ---------------------------------------------------------------------------
alter table public.admission_records enable row level security;
alter table public.admission_documents enable row level security;

revoke all on table public.admission_records from public, anon;
revoke all on table public.admission_documents from public, anon;

grant select, insert, update, delete on table public.admission_records to authenticated;
grant select, insert, update, delete on table public.admission_documents to authenticated;

grant all on table public.admission_records to service_role;
grant all on table public.admission_documents to service_role;

-- Split policies: students SELECT only; admins write; no student INSERT/UPDATE/DELETE.
drop policy if exists admission_records_admin_all on public.admission_records;
drop policy if exists admission_records_admin_select on public.admission_records;
drop policy if exists admission_records_admin_insert on public.admission_records;
drop policy if exists admission_records_admin_update on public.admission_records;
drop policy if exists admission_records_admin_delete on public.admission_records;
drop policy if exists admission_records_select_own_student on public.admission_records;

create policy admission_records_admin_select
  on public.admission_records for select to authenticated
  using (public.is_admin());

create policy admission_records_admin_insert
  on public.admission_records for insert to authenticated
  with check (public.is_admin());

create policy admission_records_admin_update
  on public.admission_records for update to authenticated
  using (public.is_admin())
  with check (public.is_admin());

create policy admission_records_admin_delete
  on public.admission_records for delete to authenticated
  using (public.is_admin() and status <> 'registered');

create policy admission_records_select_own_student
  on public.admission_records
  for select
  to authenticated
  using (
    student_user_id = auth.uid()
    and status = 'registered'
  );

drop policy if exists admission_documents_admin_all on public.admission_documents;
drop policy if exists admission_documents_admin_select on public.admission_documents;
drop policy if exists admission_documents_admin_insert on public.admission_documents;
drop policy if exists admission_documents_admin_update on public.admission_documents;
drop policy if exists admission_documents_admin_delete on public.admission_documents;
drop policy if exists admission_documents_select_own_student on public.admission_documents;

create policy admission_documents_admin_select
  on public.admission_documents for select to authenticated
  using (public.is_admin());

create policy admission_documents_admin_insert
  on public.admission_documents for insert to authenticated
  with check (
    public.is_admin()
    and exists (
      select 1 from public.admission_records r
      where r.id = admission_id
        and r.status in ('draft', 'submitted', 'under_review')
    )
  );

create policy admission_documents_admin_update
  on public.admission_documents for update to authenticated
  using (
    public.is_admin()
    and exists (
      select 1 from public.admission_records r
      where r.id = admission_id
        and r.status in ('draft', 'submitted', 'under_review')
    )
  )
  with check (
    public.is_admin()
    and exists (
      select 1 from public.admission_records r
      where r.id = admission_id
        and r.status in ('draft', 'submitted', 'under_review')
    )
  );

-- DELETE allowed for admins on draft-only rows; registered required docs also
-- blocked by enforce_admission_document_delete_guard.
create policy admission_documents_admin_delete
  on public.admission_documents for delete to authenticated
  using (
    public.is_admin()
    and exists (
      select 1 from public.admission_records r
      where r.id = admission_id
        and r.status in ('draft', 'submitted', 'under_review')
    )
  );

create policy admission_documents_select_own_student
  on public.admission_documents
  for select
  to authenticated
  using (
    exists (
      select 1
      from public.admission_records r
      where r.id = admission_documents.admission_id
        and r.student_user_id = auth.uid()
        and r.status = 'registered'
    )
  );

-- ---------------------------------------------------------------------------
-- 6. Storage bucket + admin policies
-- Path: admin/{admission_id}/{document_type}/{filename}
-- ---------------------------------------------------------------------------
-- Create bucket only if missing. Never overwrite existing size/mime config.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'admission-documents',
  'admission-documents',
  false,
  10485760,
  array[
    'application/pdf',
    'image/jpeg',
    'image/png',
    'image/webp'
  ]
)
on conflict (id) do nothing;

-- Force private if somehow public; do not change limits/mimes on existing bucket.
update storage.buckets
set public = false
where id = 'admission-documents'
  and public is distinct from false;

-- Only manage THIS feature's policy names. Do not drop unrelated storage policies.
-- Legacy V1 names (admission_storage_*_own) are left untouched if present elsewhere;
-- Cloud currently has none after V1 rollback.
drop policy if exists admission_storage_admin_select on storage.objects;
drop policy if exists admission_storage_admin_insert on storage.objects;
drop policy if exists admission_storage_admin_update on storage.objects;
drop policy if exists admission_storage_admin_delete on storage.objects;
drop policy if exists admission_storage_student_select on storage.objects;

create policy admission_storage_admin_select
  on storage.objects
  for select
  to authenticated
  using (
    bucket_id = 'admission-documents'
    and public.is_admin()
  );

create policy admission_storage_admin_insert
  on storage.objects
  for insert
  to authenticated
  with check (
    bucket_id = 'admission-documents'
    and public.is_admin()
    and (storage.foldername(name))[1] = 'admin'
    and public.try_parse_uuid((storage.foldername(name))[2]) is not null
    and exists (
      select 1
      from public.admission_records r
      where r.id = public.try_parse_uuid((storage.foldername(name))[2])
        and r.status in ('draft', 'submitted', 'under_review')
    )
  );

-- Update/delete Storage objects only while the admission is not registered.
create policy admission_storage_admin_update
  on storage.objects
  for update
  to authenticated
  using (
    bucket_id = 'admission-documents'
    and public.is_admin()
    and (storage.foldername(name))[1] = 'admin'
    and public.try_parse_uuid((storage.foldername(name))[2]) is not null
    and exists (
      select 1
      from public.admission_records r
      where r.id = public.try_parse_uuid((storage.foldername(name))[2])
        and r.status in ('draft', 'submitted', 'under_review')
    )
  )
  with check (
    bucket_id = 'admission-documents'
    and public.is_admin()
    and (storage.foldername(name))[1] = 'admin'
    and public.try_parse_uuid((storage.foldername(name))[2]) is not null
    and exists (
      select 1
      from public.admission_records r
      where r.id = public.try_parse_uuid((storage.foldername(name))[2])
        and r.status in ('draft', 'submitted', 'under_review')
    )
  );

create policy admission_storage_admin_delete
  on storage.objects
  for delete
  to authenticated
  using (
    bucket_id = 'admission-documents'
    and public.is_admin()
    and (storage.foldername(name))[1] = 'admin'
    and public.try_parse_uuid((storage.foldername(name))[2]) is not null
    and exists (
      select 1
      from public.admission_records r
      where r.id = public.try_parse_uuid((storage.foldername(name))[2])
        and r.status in ('draft', 'submitted', 'under_review')
    )
  );

create policy admission_storage_student_select
  on storage.objects
  for select
  to authenticated
  using (
    bucket_id = 'admission-documents'
    and (storage.foldername(name))[1] = 'admin'
    and public.try_parse_uuid((storage.foldername(name))[2]) is not null
    and exists (
      select 1
      from public.admission_records r
      where r.id = public.try_parse_uuid((storage.foldername(name))[2])
        and r.student_user_id = auth.uid()
        and r.status = 'registered'
    )
  );
