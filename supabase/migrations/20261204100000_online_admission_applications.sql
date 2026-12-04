-- Online admission applications from the public college website (separate project).
--
-- Flow (anonymous visitor, no account):
--   1. public_admission_programs()          → programs they can apply to
--   2. submit_online_application(details)   → creates admission_records row
--        source 'online', status 'submitted', submitted_at NULL (not finished yet);
--        returns id, reference (APP-YYYY-NNNNN) and a one-time upload token
--   3. upload files to admission-documents/online/{id}/{token}/{type}/...  (storage policy)
--      attach_online_application_document(...) records each file
--   4. finish_online_application(id, token)  → checks required documents, sets submitted_at,
--      clears the token. Only finished applications appear for staff.
-- Staff then review it in the dashboard: start registration (status → draft, the
-- registration wizard opens it) or reject it with a note.
--
-- Anonymous callers never get table access: everything goes through the SECURITY DEFINER
-- functions below, which validate input, rate-limit by email/phone and only ever insert.

-- ---------------------------------------------------------------------------
-- 1. Columns
-- ---------------------------------------------------------------------------
alter table public.admission_records
  add column if not exists reference text,
  add column if not exists upload_token text,
  add column if not exists submitted_at timestamptz,
  add column if not exists review_note text,
  add column if not exists reviewed_by uuid references public.profiles (id) on delete restrict,
  add column if not exists reviewed_at timestamptz;

create unique index if not exists admission_records_reference_ux
  on public.admission_records (reference) where reference is not null;
create index if not exists admission_records_online_idx
  on public.admission_records (source, status, submitted_at desc);

-- Online applications have no staff creator; admin records still always set it.
alter table public.admission_records alter column created_by drop not null;
alter table public.admission_records drop constraint if exists admission_records_created_by_admin_source;
alter table public.admission_records
  add constraint admission_records_created_by_admin_source
  check (source = 'online' or created_by is not null);

-- Documents uploaded by an applicant have no uploader account.
alter table public.admission_documents alter column uploaded_by drop not null;
alter table public.admission_documents drop constraint if exists admission_documents_storage_path_shape;
alter table public.admission_documents
  add constraint admission_documents_storage_path_shape
  check (storage_path ~* '^(admin|online)/[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}/.+');

create sequence if not exists public.admission_application_seq;
revoke all on sequence public.admission_application_seq from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- 2. Programs an applicant can choose (public, read-only)
-- ---------------------------------------------------------------------------
create or replace function public.public_admission_programs()
returns table (
  program_id uuid,
  program_code text,
  program_name text,
  program_type text,
  duration text,
  department_id uuid,
  department_name text,
  faculty_id uuid,
  faculty_name text
)
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select p.id, p.code, p.name, p.program_type, p.duration::text,
         d.id, d.name, f.id, f.name
  from public.programs p
  join public.departments d on d.id = p.department_id and d.status = 'active'
  join public.faculties f on f.id = d.faculty_id and f.status = 'active'
  where p.status = 'active'
  order by f.name, d.name, p.name
$$;

revoke all on function public.public_admission_programs() from public;
grant execute on function public.public_admission_programs() to anon, authenticated;

-- ---------------------------------------------------------------------------
-- 3. Submit
-- ---------------------------------------------------------------------------
create or replace function public.submit_online_application(p jsonb)
returns table (application_id uuid, reference text, upload_token text)
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_email text := lower(btrim(coalesce(p->>'email', '')));
  v_phone text := btrim(coalesce(p->>'phone', ''));
  v_dob date;
  v_self boolean := coalesce((p->>'self_responsible')::boolean, false);
  v_type text := coalesce(nullif(p->>'admission_type', ''), 'new');
  v_program record;
  v_year integer;
  v_id uuid;
  v_ref text;
  v_token text := replace(gen_random_uuid()::text, '-', '') || replace(gen_random_uuid()::text, '-', '');
  phone_re constant text := '^[+0-9][0-9 ()-]{6,24}$';
  -- Trimmed text, capped in length; NULL when empty.
  t text;
begin
  -- Required personal details
  if length(btrim(coalesce(p->>'first_name', ''))) < 2 or length(btrim(coalesce(p->>'last_name', ''))) < 2 then
    raise exception 'invalid:name' using errcode = '22023';
  end if;
  if coalesce(p->>'gender', '') not in ('male', 'female') then
    raise exception 'invalid:gender' using errcode = '22023';
  end if;
  begin
    v_dob := (p->>'date_of_birth')::date;
  exception when others then
    raise exception 'invalid:date_of_birth' using errcode = '22023';
  end;
  if v_dob is null or v_dob > (current_date - interval '14 years') or v_dob < (current_date - interval '100 years') then
    raise exception 'invalid:date_of_birth' using errcode = '22023';
  end if;
  if length(btrim(coalesce(p->>'nationality', ''))) < 2 then
    raise exception 'invalid:nationality' using errcode = '22023';
  end if;

  -- Contact
  if v_email !~ '^[^\s@]+@[^\s@]+\.[^\s@]{2,}$' or length(v_email) > 200 then
    raise exception 'invalid:email' using errcode = '22023';
  end if;
  if v_phone !~ phone_re then
    raise exception 'invalid:phone' using errcode = '22023';
  end if;
  if length(btrim(coalesce(p->>'state_region', ''))) < 2 or length(btrim(coalesce(p->>'city', ''))) < 2 then
    raise exception 'invalid:address' using errcode = '22023';
  end if;

  -- Guardian (unless self-responsible) and emergency contact
  if not v_self and (
    length(btrim(coalesce(p->>'guardian_full_name', ''))) < 2
    or length(btrim(coalesce(p->>'guardian_relationship', ''))) < 2
    or btrim(coalesce(p->>'guardian_phone', '')) !~ phone_re
  ) then
    raise exception 'invalid:guardian' using errcode = '22023';
  end if;
  if length(btrim(coalesce(p->>'emergency_full_name', ''))) < 2
     or length(btrim(coalesce(p->>'emergency_relationship', ''))) < 2
     or btrim(coalesce(p->>'emergency_phone', '')) !~ phone_re then
    raise exception 'invalid:emergency' using errcode = '22023';
  end if;

  -- Previous education
  if length(btrim(coalesce(p->>'highest_education_level', ''))) < 2
     or length(btrim(coalesce(p->>'previous_school', ''))) < 2
     or length(btrim(coalesce(p->>'qualification_obtained', ''))) < 2 then
    raise exception 'invalid:education' using errcode = '22023';
  end if;
  begin
    v_year := (p->>'graduation_year')::integer;
  exception when others then
    raise exception 'invalid:graduation_year' using errcode = '22023';
  end;
  if v_year is null or v_year < 1950 or v_year > extract(year from current_date)::integer then
    raise exception 'invalid:graduation_year' using errcode = '22023';
  end if;

  -- Program choice (must be an active program; faculty/department come from it)
  select p2.id, p2.program_type, d.id as department_id, d.faculty_id
    into v_program
  from public.programs p2
  join public.departments d on d.id = p2.department_id and d.status = 'active'
  join public.faculties f on f.id = d.faculty_id and f.status = 'active'
  where p2.id = nullif(p->>'program_id', '')::uuid and p2.status = 'active';
  if v_program.id is null then
    raise exception 'invalid:program' using errcode = '22023';
  end if;
  if v_type not in ('new', 'transfer') then
    raise exception 'invalid:admission_type' using errcode = '22023';
  end if;
  if v_type = 'transfer' and (
    length(btrim(coalesce(p->>'transfer_previous_institution', ''))) < 2
    or length(btrim(coalesce(p->>'transfer_previous_program', ''))) < 2
  ) then
    raise exception 'invalid:transfer' using errcode = '22023';
  end if;

  -- Abuse limits: at most 3 applications per email or phone per day, 300 per hour overall.
  if (select count(*) from public.admission_records r
      where r.source = 'online' and r.created_at > now() - interval '1 day'
        and (lower(r.email) = v_email or r.phone = v_phone)) >= 3 then
    raise exception 'rate_limited' using errcode = '22023';
  end if;
  if (select count(*) from public.admission_records r
      where r.source = 'online' and r.created_at > now() - interval '1 hour') >= 300 then
    raise exception 'rate_limited' using errcode = '22023';
  end if;

  v_ref := 'APP-' || to_char(now(), 'YYYY') || '-' || lpad(nextval('public.admission_application_seq')::text, 5, '0');

  insert into public.admission_records (
    source, status, created_by, reference, upload_token,
    first_name, middle_name, last_name, gender, date_of_birth, place_of_birth, nationality,
    national_id, marital_status, phone, whatsapp_phone, email, country, state_region, city,
    residential_address, self_responsible,
    guardian_full_name, guardian_relationship, guardian_phone, guardian_alt_phone,
    guardian_email, guardian_occupation, guardian_address,
    emergency_full_name, emergency_relationship, emergency_phone, emergency_alt_phone, emergency_address,
    highest_education_level, previous_school, previous_school_country, previous_school_city,
    qualification_obtained, graduation_year,
    is_transfer, transfer_previous_institution, transfer_previous_program,
    transfer_previous_student_id, transfer_notes,
    admission_type, study_level, faculty_id, department_id, program_id
  ) values (
    'online', 'submitted', null, v_ref, v_token,
    left(btrim(p->>'first_name'), 80), nullif(left(btrim(coalesce(p->>'middle_name', '')), 80), ''),
    left(btrim(p->>'last_name'), 80), p->>'gender', v_dob,
    nullif(left(btrim(coalesce(p->>'place_of_birth', '')), 120), ''),
    left(btrim(p->>'nationality'), 80),
    nullif(left(btrim(coalesce(p->>'national_id', '')), 60), ''),
    case when p->>'marital_status' in ('single', 'married', 'divorced', 'widowed', 'other') then p->>'marital_status' end,
    left(v_phone, 30),
    case when btrim(coalesce(p->>'whatsapp_phone', '')) ~ phone_re then left(btrim(p->>'whatsapp_phone'), 30) end,
    v_email,
    coalesce(nullif(left(btrim(coalesce(p->>'country', '')), 80), ''), 'Somalia'),
    left(btrim(p->>'state_region'), 80), left(btrim(p->>'city'), 80),
    nullif(left(btrim(coalesce(p->>'residential_address', '')), 200), ''),
    v_self,
    case when v_self then null else left(btrim(p->>'guardian_full_name'), 120) end,
    case when v_self then null else left(btrim(p->>'guardian_relationship'), 40) end,
    case when v_self then null else left(btrim(p->>'guardian_phone'), 30) end,
    case when v_self or btrim(coalesce(p->>'guardian_alt_phone', '')) !~ phone_re then null else left(btrim(p->>'guardian_alt_phone'), 30) end,
    case when v_self then null else nullif(left(lower(btrim(coalesce(p->>'guardian_email', ''))), 200), '') end,
    case when v_self then null else nullif(left(btrim(coalesce(p->>'guardian_occupation', '')), 120), '') end,
    case when v_self then null else nullif(left(btrim(coalesce(p->>'guardian_address', '')), 200), '') end,
    left(btrim(p->>'emergency_full_name'), 120), left(btrim(p->>'emergency_relationship'), 40),
    left(btrim(p->>'emergency_phone'), 30),
    case when btrim(coalesce(p->>'emergency_alt_phone', '')) ~ phone_re then left(btrim(p->>'emergency_alt_phone'), 30) end,
    nullif(left(btrim(coalesce(p->>'emergency_address', '')), 200), ''),
    left(btrim(p->>'highest_education_level'), 80), left(btrim(p->>'previous_school'), 160),
    nullif(left(btrim(coalesce(p->>'previous_school_country', '')), 80), ''),
    nullif(left(btrim(coalesce(p->>'previous_school_city', '')), 80), ''),
    left(btrim(p->>'qualification_obtained'), 160), v_year,
    v_type = 'transfer',
    case when v_type = 'transfer' then left(btrim(p->>'transfer_previous_institution'), 160) end,
    case when v_type = 'transfer' then left(btrim(p->>'transfer_previous_program'), 160) end,
    case when v_type = 'transfer' then nullif(left(btrim(coalesce(p->>'transfer_previous_student_id', '')), 60), '') end,
    case when v_type = 'transfer' then nullif(left(btrim(coalesce(p->>'transfer_notes', '')), 1000), '') end,
    v_type,
    case when v_program.program_type in ('bachelor', 'diploma') then v_program.program_type end,
    v_program.faculty_id, v_program.department_id, v_program.id
  )
  returning id into v_id;

  return query select v_id, v_ref, v_token;
end;
$$;

revoke all on function public.submit_online_application(jsonb) from public;
grant execute on function public.submit_online_application(jsonb) to anon, authenticated;

-- ---------------------------------------------------------------------------
-- 4. Documents
-- ---------------------------------------------------------------------------
/** True while an unfinished application accepts uploads with this token (2-hour window). */
create or replace function public.online_application_upload_open(p_id uuid, p_token text)
returns boolean
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select exists (
    select 1 from public.admission_records r
    where r.id = p_id and r.source = 'online' and r.status = 'submitted'
      and r.submitted_at is null and r.upload_token is not null
      and r.upload_token = p_token and length(p_token) = 64
      and r.created_at > now() - interval '2 hours'
  )
$$;

revoke all on function public.online_application_upload_open(uuid, text) from public;
grant execute on function public.online_application_upload_open(uuid, text) to anon, authenticated;

-- The upload policy parses the folder name; this pure helper is safe for anonymous callers.
grant execute on function public.try_parse_uuid(text) to anon;

drop policy if exists admission_storage_online_insert on storage.objects;
create policy admission_storage_online_insert on storage.objects
  for insert to anon, authenticated
  with check (
    bucket_id = 'admission-documents'
    and (storage.foldername(name))[1] = 'online'
    and public.try_parse_uuid((storage.foldername(name))[2]) is not null
    and public.online_application_upload_open(
      public.try_parse_uuid((storage.foldername(name))[2]),
      (storage.foldername(name))[3]
    )
  );

-- Staff manage online files like their own (select already covers the whole bucket).
drop policy if exists admission_storage_admin_delete_online on storage.objects;
create policy admission_storage_admin_delete_online on storage.objects
  for delete to authenticated
  using (
    bucket_id = 'admission-documents' and public.is_admin()
    and (storage.foldername(name))[1] = 'online'
  );

create or replace function public.attach_online_application_document(
  p_id uuid,
  p_token text,
  p_document_type text,
  p_storage_path text,
  p_file_name text,
  p_mime_type text,
  p_byte_size integer
)
returns uuid
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_doc uuid;
begin
  if not public.online_application_upload_open(p_id, p_token) then
    raise exception 'upload_closed' using errcode = '42501';
  end if;
  if p_document_type not in ('photo', 'national_id', 'certificate', 'transcript', 'transfer_documents', 'other') then
    raise exception 'invalid:document_type' using errcode = '22023';
  end if;
  if p_storage_path not like 'online/' || p_id::text || '/' || p_token || '/' || p_document_type || '/%' then
    raise exception 'invalid:path' using errcode = '22023';
  end if;
  if not exists (select 1 from storage.objects o where o.bucket_id = 'admission-documents' and o.name = p_storage_path) then
    raise exception 'invalid:file_missing' using errcode = '22023';
  end if;
  if (select count(*) from public.admission_documents d where d.admission_id = p_id) >= 10 then
    raise exception 'invalid:too_many_files' using errcode = '22023';
  end if;

  insert into public.admission_documents (
    admission_id, document_type, file_name, storage_path, mime_type, byte_size, uploaded_by
  ) values (
    p_id, p_document_type, left(coalesce(nullif(btrim(p_file_name), ''), 'document'), 160),
    p_storage_path, p_mime_type, p_byte_size, null
  )
  returning id into v_doc;
  return v_doc;
end;
$$;

revoke all on function public.attach_online_application_document(uuid, text, text, text, text, text, integer) from public;
grant execute on function public.attach_online_application_document(uuid, text, text, text, text, text, integer) to anon, authenticated;

-- ---------------------------------------------------------------------------
-- 5. Finish
-- ---------------------------------------------------------------------------
create or replace function public.finish_online_application(p_id uuid, p_token text)
returns text
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_ref text;
  v_transfer boolean;
  missing text[] := '{}';
begin
  if not public.online_application_upload_open(p_id, p_token) then
    raise exception 'upload_closed' using errcode = '42501';
  end if;
  select r.reference, r.is_transfer into v_ref, v_transfer from public.admission_records r where r.id = p_id;

  if not exists (select 1 from public.admission_documents d where d.admission_id = p_id and d.document_type = 'photo') then
    missing := missing || 'photo'::text;
  end if;
  if not exists (select 1 from public.admission_documents d where d.admission_id = p_id and d.document_type = 'national_id') then
    missing := missing || 'national_id'::text;
  end if;
  if not exists (select 1 from public.admission_documents d where d.admission_id = p_id and d.document_type = 'certificate') then
    missing := missing || 'certificate'::text;
  end if;
  -- Registration later needs these too (enforce_admission_registered_documents).
  if not exists (select 1 from public.admission_documents d where d.admission_id = p_id and d.document_type = 'transcript') then
    missing := missing || 'transcript'::text;
  end if;
  if v_transfer and not exists (select 1 from public.admission_documents d where d.admission_id = p_id and d.document_type = 'transfer_documents') then
    missing := missing || 'transfer_documents'::text;
  end if;
  if array_length(missing, 1) is not null then
    raise exception 'missing_documents:%', array_to_string(missing, ',') using errcode = '22023';
  end if;

  update public.admission_records
     set submitted_at = now(), upload_token = null
   where id = p_id;
  return v_ref;
end;
$$;

revoke all on function public.finish_online_application(uuid, text) from public;
grant execute on function public.finish_online_application(uuid, text) to anon, authenticated;
