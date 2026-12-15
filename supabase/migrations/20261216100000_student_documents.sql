-- Students upload their own documents from the student portal (photo, ID, certificate, …).
--
-- Admission documents stay where they are (admission_documents, uploaded during registration or
-- by online applicants). Many students have no admission record, so portal uploads get their own
-- table, keyed by the student, in the same private bucket under:
--   students/{student_user_id}/{document_type}/{uuid}-{file name}
--
-- Students: read and add their own, and remove their own uploads.
-- Admins: read all, and remove. Nobody else. No anon access. Bucket stays private; its existing
-- size (10 MB) and type (PDF/JPEG/PNG/WEBP) limits apply.

create table if not exists public.student_documents (
  id uuid primary key default gen_random_uuid(),
  student_id uuid not null references public.student_profiles (user_id) on delete cascade,
  document_type text not null,
  file_name text not null,
  storage_path text not null unique,
  mime_type text not null,
  byte_size bigint not null,
  uploaded_by uuid references public.profiles (id) on delete set null default auth.uid(),
  created_at timestamptz not null default now(),
  constraint student_documents_type_check
    check (document_type in ('photo', 'national_id', 'certificate', 'transcript', 'transfer_documents', 'other')),
  constraint student_documents_size_check check (byte_size > 0 and byte_size <= 10485760),
  constraint student_documents_mime_check
    check (mime_type in ('application/pdf', 'image/jpeg', 'image/png', 'image/webp')),
  constraint student_documents_path_check
    check (storage_path like 'students/' || student_id::text || '/' || document_type || '/%')
);

create index if not exists student_documents_student_idx on public.student_documents (student_id, created_at desc);

comment on table public.student_documents is
  'Documents a student uploads from the student portal (separate from admission_documents).';

alter table public.student_documents enable row level security;

drop policy if exists student_documents_select_own on public.student_documents;
create policy student_documents_select_own on public.student_documents
  for select to authenticated
  using (student_id = auth.uid());

drop policy if exists student_documents_insert_own on public.student_documents;
create policy student_documents_insert_own on public.student_documents
  for insert to authenticated
  with check (student_id = auth.uid() and public.is_student());

drop policy if exists student_documents_delete_own on public.student_documents;
create policy student_documents_delete_own on public.student_documents
  for delete to authenticated
  using (student_id = auth.uid());

drop policy if exists student_documents_admin_select on public.student_documents;
create policy student_documents_admin_select on public.student_documents
  for select to authenticated
  using (public.is_admin());

drop policy if exists student_documents_admin_delete on public.student_documents;
create policy student_documents_admin_delete on public.student_documents
  for delete to authenticated
  using (public.is_admin());

revoke all on table public.student_documents from anon;
grant select, insert, delete on table public.student_documents to authenticated;

-- Storage: students/{uid}/... in the private admission-documents bucket.
drop policy if exists student_documents_storage_insert_own on storage.objects;
create policy student_documents_storage_insert_own on storage.objects
  for insert to authenticated
  with check (
    bucket_id = 'admission-documents'
    and (storage.foldername(name))[1] = 'students'
    and (storage.foldername(name))[2] = auth.uid()::text
    and public.is_student()
  );

drop policy if exists student_documents_storage_select_own on storage.objects;
create policy student_documents_storage_select_own on storage.objects
  for select to authenticated
  using (
    bucket_id = 'admission-documents'
    and (storage.foldername(name))[1] = 'students'
    and (storage.foldername(name))[2] = auth.uid()::text
  );

drop policy if exists student_documents_storage_delete_own on storage.objects;
create policy student_documents_storage_delete_own on storage.objects
  for delete to authenticated
  using (
    bucket_id = 'admission-documents'
    and (storage.foldername(name))[1] = 'students'
    and (storage.foldername(name))[2] = auth.uid()::text
  );

drop policy if exists student_documents_storage_admin_select on storage.objects;
create policy student_documents_storage_admin_select on storage.objects
  for select to authenticated
  using (
    bucket_id = 'admission-documents'
    and (storage.foldername(name))[1] = 'students'
    and public.is_admin()
  );

drop policy if exists student_documents_storage_admin_delete on storage.objects;
create policy student_documents_storage_admin_delete on storage.objects
  for delete to authenticated
  using (
    bucket_id = 'admission-documents'
    and (storage.foldername(name))[1] = 'students'
    and public.is_admin()
  );
