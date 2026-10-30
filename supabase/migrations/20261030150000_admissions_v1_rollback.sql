-- PPC Admissions V1 — full rollback (forward-only).
-- Reverses database objects introduced by:
--   20261030120000_admissions_v1_schema.sql
--   20261030120010_admissions_v1_functions.sql
--   20261030120020_admissions_v1_rls_and_storage.sql
--
-- PRESERVES (do not touch):
--   profiles, student_profiles, instructor_profiles, user_roles,
--   programs, academic_years, semesters, courses, course_offerings,
--   enrollments, course_enrollments, finance/payment tables,
--   notifications infrastructure, shared auth helpers (is_admin, etc.),
--   try_parse_uuid(text), set_updated_at(), allocate_next_student_number(),
--   shared Storage buckets/policies, pre-existing catalog RLS policies
--   (programs_select_active, academic_years_select_active_related, …).
--
-- NOTE: grant_student_role_on_enrollment_activation was introduced only by
-- Admissions V1. Student role assignment remains via Admin Students provisioning.
-- Pre-existing Admin Enrollment activation workflow is unchanged aside from
-- removing this Admissions-only trigger.

-- ---------------------------------------------------------------------------
-- 1. Storage policies (Admissions-only)
-- ---------------------------------------------------------------------------
-- Drop Admissions Storage RLS. The empty private bucket `admission-documents`
-- cannot be deleted via SQL (storage.protect_delete / platform guards).
-- Remove it from the Supabase Dashboard → Storage after this migration if desired.
drop policy if exists admission_storage_select_own on storage.objects;
drop policy if exists admission_storage_insert_own on storage.objects;
drop policy if exists admission_storage_update_own on storage.objects;
drop policy if exists admission_storage_delete_own on storage.objects;

-- ---------------------------------------------------------------------------
-- 2. Admissions-only catalog policies / anon grant (Phase 1 policies remain)
-- ---------------------------------------------------------------------------
drop policy if exists programs_select_active_anon on public.programs;
drop policy if exists programs_select_active_authenticated on public.programs;
drop policy if exists academic_years_select_active_authenticated on public.academic_years;
drop policy if exists semesters_select_active_authenticated on public.semesters;

revoke select on table public.programs from anon;

-- ---------------------------------------------------------------------------
-- 3. Admissions table RLS policies (tables dropped below; explicit for clarity)
-- ---------------------------------------------------------------------------
drop policy if exists admission_applications_select_own on public.admission_applications;
drop policy if exists admission_applications_insert_own_draft on public.admission_applications;
drop policy if exists admission_applications_update_own_draft on public.admission_applications;

drop policy if exists admission_documents_select_own on public.admission_application_documents;
drop policy if exists admission_documents_insert_own on public.admission_application_documents;
drop policy if exists admission_documents_delete_own_draft on public.admission_application_documents;

drop policy if exists admission_messages_select_own on public.admission_application_messages;
drop policy if exists admission_messages_insert_participant on public.admission_application_messages;

drop policy if exists admission_notes_admin_select on public.admission_application_notes;
drop policy if exists admission_notes_admin_insert on public.admission_application_notes;

drop policy if exists admission_placement_corrections_admin_select
  on public.admission_placement_corrections;

-- ---------------------------------------------------------------------------
-- 4. Triggers (Admissions-owned + enrollment activation bridge from V1)
-- ---------------------------------------------------------------------------
drop trigger if exists admission_documents_quota
  on public.admission_application_documents;
drop trigger if exists admission_applications_academic_immutable
  on public.admission_applications;
drop trigger if exists admission_applications_set_updated_at
  on public.admission_applications;
drop trigger if exists enrollments_grant_student_role_on_active
  on public.enrollments;

-- ---------------------------------------------------------------------------
-- 5. Functions / RPCs introduced by Admissions V1
-- ---------------------------------------------------------------------------
drop function if exists public.decide_admission_application(uuid, text, text);
drop function if exists public.admin_correct_admission_placement(uuid, uuid, uuid, uuid, text);
drop function if exists public.submit_admission_application(uuid);
drop function if exists public.start_admission_application(uuid);
drop function if exists public.ensure_own_profile(text, text, text, text);
drop function if exists public.enforce_admission_document_quota();
drop function if exists public.enforce_admission_academic_immutable();
drop function if exists public.grant_student_role_on_enrollment_activation();
drop function if exists public.allocate_next_application_reference();

-- ---------------------------------------------------------------------------
-- 6. Tables (child → parent). CASCADE drops residual grants/indexes.
-- ---------------------------------------------------------------------------
drop table if exists public.admission_placement_corrections cascade;
drop table if exists public.admission_application_notes cascade;
drop table if exists public.admission_application_messages cascade;
drop table if exists public.admission_application_documents cascade;
drop table if exists public.admission_applications cascade;
drop table if exists public.admission_application_counters cascade;
