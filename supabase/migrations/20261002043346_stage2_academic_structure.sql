-- PPC Stage 2 — Academic Structure
-- Tables: programs, academic_years, semesters, courses, course_offerings
-- Preserves Stage 1. No seed data. No RLS policies (role model pending).
-- Reuses public.set_updated_at() from Stage 1.

-- ---------------------------------------------------------------------------
-- 1. programs
-- ---------------------------------------------------------------------------
create table public.programs (
  id uuid primary key default gen_random_uuid(),
  code text not null unique,
  name text not null,
  program_type text not null
    check (program_type in ('bachelor', 'diploma', 'short_course')),
  description text,
  duration text,
  status text not null default 'active'
    check (status in ('active', 'inactive', 'archived')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index programs_program_type_idx on public.programs (program_type);
create index programs_status_idx on public.programs (status);

create trigger programs_set_updated_at
  before update on public.programs
  for each row
  execute function public.set_updated_at();

comment on table public.programs is 'PPC academic programs (bachelor, diploma, short_course).';

-- ---------------------------------------------------------------------------
-- 2. academic_years
-- ---------------------------------------------------------------------------
create table public.academic_years (
  id uuid primary key default gen_random_uuid(),
  program_id uuid not null
    references public.programs (id) on delete restrict,
  name text not null,
  year_number integer not null
    check (year_number > 0),
  status text not null default 'active'
    check (status in ('active', 'inactive', 'archived')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (program_id, year_number)
);

-- UNIQUE (program_id, year_number) indexes (program_id) and (program_id, year_number)

create trigger academic_years_set_updated_at
  before update on public.academic_years
  for each row
  execute function public.set_updated_at();

comment on table public.academic_years is 'Academic years scoped to a program; same calendar name may exist across programs.';

-- ---------------------------------------------------------------------------
-- 3. semesters
-- ---------------------------------------------------------------------------
create table public.semesters (
  id uuid primary key default gen_random_uuid(),
  academic_year_id uuid not null
    references public.academic_years (id) on delete restrict,
  name text not null,
  semester_number integer not null
    check (semester_number > 0),
  status text not null default 'active'
    check (status in ('active', 'inactive', 'archived')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (academic_year_id, semester_number)
);

-- UNIQUE (academic_year_id, semester_number) indexes both required lookup patterns

create trigger semesters_set_updated_at
  before update on public.semesters
  for each row
  execute function public.set_updated_at();

comment on table public.semesters is 'Semesters belonging to an academic year; names are not globally unique.';

-- ---------------------------------------------------------------------------
-- 4. courses
-- ---------------------------------------------------------------------------
create table public.courses (
  id uuid primary key default gen_random_uuid(),
  code text not null unique,
  title text not null,
  description text,
  credits numeric
    check (credits is null or credits > 0),
  status text not null default 'active'
    check (status in ('active', 'inactive', 'archived')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index courses_status_idx on public.courses (status);

create trigger courses_set_updated_at
  before update on public.courses
  for each row
  execute function public.set_updated_at();

comment on table public.courses is 'Reusable course definitions; offerings carry semester and instructor.';

-- ---------------------------------------------------------------------------
-- 5. course_offerings
-- ---------------------------------------------------------------------------
create table public.course_offerings (
  id uuid primary key default gen_random_uuid(),
  course_id uuid not null
    references public.courses (id) on delete restrict,
  semester_id uuid not null
    references public.semesters (id) on delete restrict,
  instructor_id uuid not null
    references public.instructor_profiles (user_id) on delete restrict,
  status text not null default 'active'
    check (status in ('planned', 'active', 'completed', 'cancelled')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (course_id, semester_id, instructor_id)
);

-- UNIQUE (course_id, semester_id, instructor_id) covers course_id prefix lookups
create index course_offerings_semester_id_idx on public.course_offerings (semester_id);
create index course_offerings_instructor_id_idx on public.course_offerings (instructor_id);
create index course_offerings_status_idx on public.course_offerings (status);

create trigger course_offerings_set_updated_at
  before update on public.course_offerings
  for each row
  execute function public.set_updated_at();

comment on table public.course_offerings is 'Course taught in a semester by an instructor; program/year inferred via semester.';

-- ---------------------------------------------------------------------------
-- Lock-down (same Stage 1 approach: RLS on, no policies, revoke API grants)
-- ---------------------------------------------------------------------------
alter table public.programs enable row level security;
alter table public.academic_years enable row level security;
alter table public.semesters enable row level security;
alter table public.courses enable row level security;
alter table public.course_offerings enable row level security;

revoke all on table public.programs from anon, authenticated;
revoke all on table public.academic_years from anon, authenticated;
revoke all on table public.semesters from anon, authenticated;
revoke all on table public.courses from anon, authenticated;
revoke all on table public.course_offerings from anon, authenticated;
