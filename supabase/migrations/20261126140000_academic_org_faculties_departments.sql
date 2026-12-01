-- PPC Phase 2 — Faculties, Departments, and program → department link.
-- Clean Cloud state: application data was reset; only admin account remains.
-- NOT APPLIED: keep unapplied until explicit Cloud approval.
--
-- Hierarchy: Faculty → Department → Program → Course (via program_courses).
-- Department uniqueness: institution-wide UNIQUE(code).
-- Faculty uniqueness: UNIQUE(code).
-- ON DELETE RESTRICT prevents accidental faculty/department deletion when dependents exist.

-- ---------------------------------------------------------------------------
-- 1. faculties
-- ---------------------------------------------------------------------------
create table public.faculties (
  id uuid primary key default gen_random_uuid(),
  code text not null,
  name text not null,
  description text,
  status text not null default 'active'
    check (status in ('active', 'inactive')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint faculties_code_key unique (code),
  constraint faculties_code_format check (code ~ '^[A-Z][A-Z0-9-]{1,15}$'),
  constraint faculties_name_nonempty check (char_length(trim(name)) >= 2)
);

create index faculties_status_idx on public.faculties (status);

create trigger faculties_set_updated_at
  before update on public.faculties
  for each row
  execute function public.set_updated_at();

comment on table public.faculties is
  'Top-level academic organization unit. Programs hang under departments within a faculty.';

-- ---------------------------------------------------------------------------
-- 2. departments
-- ---------------------------------------------------------------------------
create table public.departments (
  id uuid primary key default gen_random_uuid(),
  faculty_id uuid not null
    references public.faculties (id) on delete restrict,
  code text not null,
  name text not null,
  description text,
  status text not null default 'active'
    check (status in ('active', 'inactive')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint departments_code_key unique (code),
  constraint departments_code_format check (code ~ '^[A-Z][A-Z0-9-]{1,15}$'),
  constraint departments_name_nonempty check (char_length(trim(name)) >= 2)
);

create index departments_faculty_id_idx on public.departments (faculty_id);
create index departments_status_idx on public.departments (status);

create trigger departments_set_updated_at
  before update on public.departments
  for each row
  execute function public.set_updated_at();

comment on table public.departments is
  'Department belongs to exactly one faculty. Codes are unique across the institution.';
comment on column public.departments.code is
  'Institution-wide unique department code (not scoped per faculty).';

-- ---------------------------------------------------------------------------
-- 3. programs.department_id
-- ---------------------------------------------------------------------------
-- Nullable at DB level so short-course / transitional rows are possible;
-- admin create/update validates an active department is assigned.
alter table public.programs
  add column department_id uuid
    references public.departments (id) on delete restrict;

create index programs_department_id_idx on public.programs (department_id);

comment on column public.programs.department_id is
  'Department assignment under Faculty → Department → Program. Null means Unassigned.';
