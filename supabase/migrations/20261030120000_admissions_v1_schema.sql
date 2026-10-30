-- PPC Admissions V1 — online applications schema (forward-only).
-- DO NOT apply without explicit approval. No cloud push in this phase.
--
-- Reuses: profiles, programs, academic_years, semesters, enrollments,
-- allocate_next_student_number(). Does NOT assign student role on signup.
-- Acceptance → enrollment is handled in functions migration.

-- ---------------------------------------------------------------------------
-- Reference counters (APP-YYYY-nnn)
-- ---------------------------------------------------------------------------
create table if not exists public.admission_application_counters (
  year integer primary key check (year >= 2000 and year <= 2100),
  last_value integer not null check (last_value >= 0),
  updated_at timestamptz not null default now()
);

comment on table public.admission_application_counters is
  'Per-year allocator for admission application reference numbers (APP-YYYY-nnn).';

alter table public.admission_application_counters enable row level security;
revoke all on table public.admission_application_counters from public;
revoke all on table public.admission_application_counters from anon, authenticated;
grant all on table public.admission_application_counters to service_role;

-- ---------------------------------------------------------------------------
-- Applications
-- ---------------------------------------------------------------------------
create table public.admission_applications (
  id uuid primary key default gen_random_uuid(),
  reference_number text not null unique,
  user_id uuid not null references public.profiles (id) on delete restrict,

  status text not null default 'draft'
    check (status in (
      'draft',
      'submitted',
      'under_review',
      'info_required',
      'accepted',
      'rejected'
    )),

  -- Personal (Step 1)
  first_name text not null default '',
  middle_name text,
  last_name text not null default '',
  date_of_birth date,
  gender text
    check (gender is null or gender in ('female', 'male', 'other', 'prefer_not_to_say')),
  email text not null default '',
  phone text,
  address text,
  country text not null default 'Somalia',

  -- Academic background (Step 2)
  previous_school text,
  highest_qualification text,
  graduation_year integer
    check (graduation_year is null or (graduation_year >= 1950 and graduation_year <= 2100)),
  academic_notes text,

  -- Program selection (Step 3)
  program_id uuid not null references public.programs (id) on delete restrict,
  academic_year_id uuid,
  semester_id uuid,

  -- Acceptance bridge
  enrollment_id uuid references public.enrollments (id) on delete restrict,
  decided_at timestamptz,
  decided_by uuid references public.profiles (id) on delete set null,
  decision_reason text,

  submitted_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),

  constraint admission_applications_semester_requires_year check (
    semester_id is null or academic_year_id is not null
  ),
  constraint admission_applications_academic_year_program_fkey
    foreign key (academic_year_id, program_id)
    references public.academic_years (id, program_id)
    on delete restrict,
  constraint admission_applications_semester_year_fkey
    foreign key (semester_id, academic_year_id)
    references public.semesters (id, academic_year_id)
    on delete restrict,
  constraint admission_applications_accepted_has_enrollment check (
    status <> 'accepted' or enrollment_id is not null
  )
);

create index admission_applications_user_id_idx
  on public.admission_applications (user_id);
create index admission_applications_program_id_idx
  on public.admission_applications (program_id);
create index admission_applications_status_idx
  on public.admission_applications (status);
create index admission_applications_reference_number_idx
  on public.admission_applications (reference_number);

-- One open application per user+program+period shape.
-- Open = draft | info_required | submitted | under_review (not accepted/rejected).
create unique index admission_applications_open_semester_ux
  on public.admission_applications (user_id, program_id, academic_year_id, semester_id)
  where status in ('draft', 'info_required', 'submitted', 'under_review')
    and academic_year_id is not null
    and semester_id is not null;

create unique index admission_applications_open_year_ux
  on public.admission_applications (user_id, program_id, academic_year_id)
  where status in ('draft', 'info_required', 'submitted', 'under_review')
    and academic_year_id is not null
    and semester_id is null;

create unique index admission_applications_open_short_ux
  on public.admission_applications (user_id, program_id)
  where status in ('draft', 'info_required', 'submitted', 'under_review')
    and academic_year_id is null
    and semester_id is null;

create trigger admission_applications_set_updated_at
  before update on public.admission_applications
  for each row
  execute function public.set_updated_at();

comment on table public.admission_applications is
  'Online admissions applications. Student role / student_profiles are created on accept; enrollment is pending until Admin Enrollment activates it.';

-- ---------------------------------------------------------------------------
-- Documents (Storage metadata only)
-- ---------------------------------------------------------------------------
create table public.admission_application_documents (
  id uuid primary key default gen_random_uuid(),
  application_id uuid not null
    references public.admission_applications (id) on delete restrict,
  document_type text not null
    check (document_type in (
      'id_document',
      'transcript',
      'certificate',
      'photo',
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
  -- Path must be {user_id}/{application_id}/{filename}
  -- UUID segments align with public.try_parse_uuid (RFC version 1–8, variant 8/9/a/b).
  constraint admission_documents_storage_path_shape check (
    storage_path ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}/[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}/.+'
  )
);

create index admission_application_documents_application_id_idx
  on public.admission_application_documents (application_id);

comment on table public.admission_application_documents is
  'Admission document metadata. Binary objects live in private Storage bucket admission-documents.';

-- ---------------------------------------------------------------------------
-- Applicant-visible messages
-- ---------------------------------------------------------------------------
create table public.admission_application_messages (
  id uuid primary key default gen_random_uuid(),
  application_id uuid not null
    references public.admission_applications (id) on delete restrict,
  body text not null check (char_length(trim(body)) > 0),
  is_from_admin boolean not null default false,
  created_by uuid not null references public.profiles (id) on delete restrict,
  created_at timestamptz not null default now()
);

create index admission_application_messages_application_id_idx
  on public.admission_application_messages (application_id);

comment on table public.admission_application_messages is
  'Messages visible to the applicant (requests for info, decision notices).';

-- ---------------------------------------------------------------------------
-- Admin-only internal notes (never exposed to applicants)
-- ---------------------------------------------------------------------------
create table public.admission_application_notes (
  id uuid primary key default gen_random_uuid(),
  application_id uuid not null
    references public.admission_applications (id) on delete restrict,
  body text not null check (char_length(trim(body)) > 0),
  created_by uuid not null references public.profiles (id) on delete restrict,
  created_at timestamptz not null default now()
);

create index admission_application_notes_application_id_idx
  on public.admission_application_notes (application_id);

comment on table public.admission_application_notes is
  'Internal admissions review notes. Applicants must never SELECT this table.';

-- ---------------------------------------------------------------------------
-- Admin placement correction audit (immutable history)
-- ---------------------------------------------------------------------------
create table public.admission_placement_corrections (
  id uuid primary key default gen_random_uuid(),
  application_id uuid not null
    references public.admission_applications (id) on delete restrict,
  corrected_by uuid not null
    references public.profiles (id) on delete restrict,
  previous_program_id uuid not null
    references public.programs (id) on delete restrict,
  previous_academic_year_id uuid,
  previous_semester_id uuid,
  new_program_id uuid not null
    references public.programs (id) on delete restrict,
  new_academic_year_id uuid,
  new_semester_id uuid,
  reason text not null check (char_length(trim(reason)) > 0),
  created_at timestamptz not null default now(),
  constraint admission_placement_corrections_prev_semester_year check (
    previous_semester_id is null or previous_academic_year_id is not null
  ),
  constraint admission_placement_corrections_new_semester_year check (
    new_semester_id is null or new_academic_year_id is not null
  )
);

create index admission_placement_corrections_application_id_idx
  on public.admission_placement_corrections (application_id);
create index admission_placement_corrections_corrected_by_idx
  on public.admission_placement_corrections (corrected_by);
create index admission_placement_corrections_created_at_idx
  on public.admission_placement_corrections (created_at desc);

comment on table public.admission_placement_corrections is
  'Immutable admin audit of program/year/semester corrections. Applicants must never access this table.';
