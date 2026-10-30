-- PPC Admissions V1 — RLS, column grants, private storage (forward-only).
-- DO NOT apply without approval.
--
-- Security model (Assignment V1 pattern):
-- - Applicants SELECT own rows; UPDATE only applicant-editable columns.
-- - Privileged columns (status, enrollment_id, decided_*, reference_number, …)
--   are NOT granted for authenticated UPDATE/INSERT — only DEFINER RPCs write them.
-- - Application INSERT is RPC-only (start_admission_application).
-- - Final accept/reject is RPC-only (decide_admission_application).
-- - Storage path: {auth.uid()}/{application_id}/{filename} with ownership checks.

-- ---------------------------------------------------------------------------
-- Table privileges
-- ---------------------------------------------------------------------------
alter table public.admission_applications enable row level security;
alter table public.admission_application_documents enable row level security;
alter table public.admission_application_messages enable row level security;
alter table public.admission_application_notes enable row level security;
alter table public.admission_placement_corrections enable row level security;

revoke all on table public.admission_applications from public, anon;
revoke all on table public.admission_application_documents from public, anon;
revoke all on table public.admission_application_messages from public, anon;
revoke all on table public.admission_application_notes from public, anon;
revoke all on table public.admission_placement_corrections from public, anon, authenticated;

-- Applications: SELECT + content-only UPDATE. No INSERT (start RPC). No privileged UPDATE.
revoke insert, update, delete on table public.admission_applications from authenticated;
revoke insert (
  id,
  reference_number,
  user_id,
  status,
  first_name,
  middle_name,
  last_name,
  date_of_birth,
  gender,
  email,
  phone,
  address,
  country,
  previous_school,
  highest_qualification,
  graduation_year,
  academic_notes,
  program_id,
  academic_year_id,
  semester_id,
  enrollment_id,
  decided_at,
  decided_by,
  decision_reason,
  submitted_at,
  created_at,
  updated_at
) on table public.admission_applications from authenticated;

revoke update (
  id,
  reference_number,
  user_id,
  status,
  enrollment_id,
  decided_at,
  decided_by,
  decision_reason,
  submitted_at,
  created_at,
  updated_at
) on table public.admission_applications from authenticated;

grant select on table public.admission_applications to authenticated;
grant update (
  first_name,
  middle_name,
  last_name,
  date_of_birth,
  gender,
  email,
  phone,
  address,
  country,
  previous_school,
  highest_qualification,
  graduation_year,
  academic_notes,
  program_id,
  academic_year_id,
  semester_id
) on table public.admission_applications to authenticated;

grant select, insert, delete on table public.admission_application_documents to authenticated;
grant select, insert on table public.admission_application_messages to authenticated;
grant select, insert on table public.admission_application_notes to authenticated;
-- Placement corrections: admin SELECT only. INSERT via DEFINER RPC only (no authenticated INSERT).
grant select on table public.admission_placement_corrections to authenticated;

grant all on table public.admission_applications to service_role;
grant all on table public.admission_application_documents to service_role;
grant all on table public.admission_application_messages to service_role;
grant all on table public.admission_application_notes to service_role;
grant all on table public.admission_placement_corrections to service_role;

-- ---------------------------------------------------------------------------
-- Applications policies
-- ---------------------------------------------------------------------------
create policy admission_applications_select_own
  on public.admission_applications
  for select to authenticated
  using (user_id = auth.uid() or public.is_admin());

-- Defense in depth: if INSERT is ever re-granted, only draft rows for self.
create policy admission_applications_insert_own_draft
  on public.admission_applications
  for insert to authenticated
  with check (
    user_id = auth.uid()
    and status = 'draft'
    and enrollment_id is null
    and decided_by is null
    and decided_at is null
    and submitted_at is null
  );

-- Applicants may update content while draft/info_required; status cannot change
-- via column grants. Admins have no table UPDATE grant for status either —
-- decisions go through decide_admission_application.
create policy admission_applications_update_own_draft
  on public.admission_applications
  for update to authenticated
  using (
    user_id = auth.uid()
    and status in ('draft', 'info_required')
  )
  with check (
    user_id = auth.uid()
    and status in ('draft', 'info_required')
  );

-- ---------------------------------------------------------------------------
-- Documents
-- ---------------------------------------------------------------------------
create policy admission_documents_select_own
  on public.admission_application_documents
  for select to authenticated
  using (
    exists (
      select 1 from public.admission_applications a
      where a.id = application_id
        and (a.user_id = auth.uid() or public.is_admin())
    )
  );

create policy admission_documents_insert_own
  on public.admission_application_documents
  for insert to authenticated
  with check (
    uploaded_by = auth.uid()
    and storage_path like (auth.uid()::text || '/' || application_id::text || '/%')
    and exists (
      select 1 from public.admission_applications a
      where a.id = application_id
        and a.user_id = auth.uid()
        and a.status in ('draft', 'info_required')
    )
  );

create policy admission_documents_delete_own_draft
  on public.admission_application_documents
  for delete to authenticated
  using (
    exists (
      select 1 from public.admission_applications a
      where a.id = application_id
        and a.user_id = auth.uid()
        and a.status in ('draft', 'info_required')
    )
    or public.is_admin()
  );

-- ---------------------------------------------------------------------------
-- Messages (applicant + admin readable; applicant insert only as self replies)
-- ---------------------------------------------------------------------------
create policy admission_messages_select_own
  on public.admission_application_messages
  for select to authenticated
  using (
    exists (
      select 1 from public.admission_applications a
      where a.id = application_id
        and (a.user_id = auth.uid() or public.is_admin())
    )
  );

create policy admission_messages_insert_participant
  on public.admission_application_messages
  for insert to authenticated
  with check (
    created_by = auth.uid()
    and (
      (
        public.is_admin()
        and is_from_admin = true
      )
      or (
        not public.is_admin()
        and is_from_admin = false
        and exists (
          select 1 from public.admission_applications a
          where a.id = application_id
            and a.user_id = auth.uid()
            and a.status in ('info_required', 'submitted', 'under_review')
        )
      )
    )
  );

-- ---------------------------------------------------------------------------
-- Notes — admin only (no applicant policies)
-- ---------------------------------------------------------------------------
create policy admission_notes_admin_select
  on public.admission_application_notes
  for select to authenticated
  using (public.is_admin());

create policy admission_notes_admin_insert
  on public.admission_application_notes
  for insert to authenticated
  with check (public.is_admin() and created_by = auth.uid());

-- ---------------------------------------------------------------------------
-- Placement corrections — admin read-only (immutable; writes via DEFINER RPC)
-- ---------------------------------------------------------------------------
create policy admission_placement_corrections_admin_select
  on public.admission_placement_corrections
  for select to authenticated
  using (public.is_admin());

-- No INSERT/UPDATE/DELETE policies for authenticated.
-- admin_correct_admission_placement (SECURITY DEFINER) writes audit rows.

-- ---------------------------------------------------------------------------
-- Applicant catalog read access (Apply workflow; no portal role required)
-- Additive policies OR with existing student/instructor/admin policies.
-- anon: active programs only (public Apply browse before sign-in).
-- authenticated: active programs + related years/semesters for the form.
-- ---------------------------------------------------------------------------
grant select on table public.programs to anon;

create policy programs_select_active_anon
  on public.programs
  for select to anon
  using (status = 'active');

create policy programs_select_active_authenticated
  on public.programs
  for select to authenticated
  using (status = 'active');

create policy academic_years_select_active_authenticated
  on public.academic_years
  for select to authenticated
  using (
    status = 'active'
    and exists (
      select 1
      from public.programs p
      where p.id = academic_years.program_id
        and p.status = 'active'
    )
  );

create policy semesters_select_active_authenticated
  on public.semesters
  for select to authenticated
  using (
    status = 'active'
    and exists (
      select 1
      from public.academic_years ay
      join public.programs p on p.id = ay.program_id
      where ay.id = semesters.academic_year_id
        and ay.status = 'active'
        and p.status = 'active'
    )
  );

-- ---------------------------------------------------------------------------
-- Storage bucket: private admission-documents
-- Path: {user_id}/{application_id}/{filename}
-- Uses public.try_parse_uuid from Assignment V1 storage hardening.
-- ---------------------------------------------------------------------------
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
on conflict (id) do update
set
  public = excluded.public,
  file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;

create policy admission_storage_select_own
  on storage.objects
  for select to authenticated
  using (
    bucket_id = 'admission-documents'
    and (
      public.is_admin()
      or (
        (storage.foldername(name))[1] = auth.uid()::text
        and public.try_parse_uuid((storage.foldername(name))[2]) is not null
        and exists (
          select 1
          from public.admission_applications a
          where a.id = public.try_parse_uuid((storage.foldername(name))[2])
            and a.user_id = auth.uid()
        )
      )
    )
  );

create policy admission_storage_insert_own
  on storage.objects
  for insert to authenticated
  with check (
    bucket_id = 'admission-documents'
    and (storage.foldername(name))[1] = auth.uid()::text
    and public.try_parse_uuid((storage.foldername(name))[2]) is not null
    and exists (
      select 1
      from public.admission_applications a
      where a.id = public.try_parse_uuid((storage.foldername(name))[2])
        and a.user_id = auth.uid()
        and a.status in ('draft', 'info_required')
    )
  );

create policy admission_storage_update_own
  on storage.objects
  for update to authenticated
  using (
    bucket_id = 'admission-documents'
    and (storage.foldername(name))[1] = auth.uid()::text
    and public.try_parse_uuid((storage.foldername(name))[2]) is not null
    and exists (
      select 1
      from public.admission_applications a
      where a.id = public.try_parse_uuid((storage.foldername(name))[2])
        and a.user_id = auth.uid()
        and a.status in ('draft', 'info_required')
    )
  )
  with check (
    bucket_id = 'admission-documents'
    and (storage.foldername(name))[1] = auth.uid()::text
    and public.try_parse_uuid((storage.foldername(name))[2]) is not null
    and exists (
      select 1
      from public.admission_applications a
      where a.id = public.try_parse_uuid((storage.foldername(name))[2])
        and a.user_id = auth.uid()
        and a.status in ('draft', 'info_required')
    )
  );

create policy admission_storage_delete_own
  on storage.objects
  for delete to authenticated
  using (
    bucket_id = 'admission-documents'
    and (
      public.is_admin()
      or (
        (storage.foldername(name))[1] = auth.uid()::text
        and public.try_parse_uuid((storage.foldername(name))[2]) is not null
        and exists (
          select 1
          from public.admission_applications a
          where a.id = public.try_parse_uuid((storage.foldername(name))[2])
            and a.user_id = auth.uid()
            and a.status in ('draft', 'info_required')
        )
      )
    )
  );
