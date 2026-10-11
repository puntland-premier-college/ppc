-- PPC Stage 1 — Identity & Users
-- Tables: profiles, student_profiles, instructor_profiles, user_roles
-- No seed data. No finance/academic tables. No RLS policies (role model pending).

-- ---------------------------------------------------------------------------
-- Helper: keep updated_at current on row changes
-- ---------------------------------------------------------------------------
create or replace function public.set_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

-- ---------------------------------------------------------------------------
-- 1. profiles
-- ---------------------------------------------------------------------------
create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  full_name text not null,
  email text,
  phone text,
  avatar_url text,
  date_of_birth date,
  city text,
  country text not null default 'Somalia',
  status text not null default 'active'
    check (status in ('active', 'suspended', 'inactive')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index profiles_status_idx on public.profiles (status);

create trigger profiles_set_updated_at
  before update on public.profiles
  for each row
  execute function public.set_updated_at();

comment on table public.profiles is 'Base profile for every authenticated PPC user; id matches auth.users.id.';

-- ---------------------------------------------------------------------------
-- 2. student_profiles
-- ---------------------------------------------------------------------------
create table public.student_profiles (
  user_id uuid primary key references public.profiles (id) on delete cascade,
  student_number text not null unique,
  admission_date date,
  status text not null default 'active'
    check (status in ('active', 'suspended', 'inactive')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- student_number UNIQUE constraint provides the required index

create trigger student_profiles_set_updated_at
  before update on public.student_profiles
  for each row
  execute function public.set_updated_at();

comment on table public.student_profiles is 'Student-specific extension of profiles; user_id is PK and FK.';

-- ---------------------------------------------------------------------------
-- 3. instructor_profiles
-- ---------------------------------------------------------------------------
create table public.instructor_profiles (
  user_id uuid primary key references public.profiles (id) on delete cascade,
  instructor_number text not null unique,
  specialization text,
  bio text,
  status text not null default 'active'
    check (status in ('active', 'suspended', 'inactive')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- instructor_number UNIQUE constraint provides the required index

create trigger instructor_profiles_set_updated_at
  before update on public.instructor_profiles
  for each row
  execute function public.set_updated_at();

comment on table public.instructor_profiles is 'Instructor-specific extension of profiles; user_id is PK and FK.';

-- ---------------------------------------------------------------------------
-- 4. user_roles
-- ---------------------------------------------------------------------------
create table public.user_roles (
  user_id uuid not null references public.profiles (id) on delete cascade,
  role text not null
    check (role in ('student', 'instructor', 'admin')),
  created_at timestamptz not null default now(),
  primary key (user_id, role)
);

create index user_roles_role_idx on public.user_roles (role);

comment on table public.user_roles is 'Application roles; composite PK allows multiple roles per user.';

-- ---------------------------------------------------------------------------
-- Lock-down (no access policies yet — RLS phase comes later)
-- Enable RLS so tables are not publicly readable via the Data API.
-- Revoke default table grants from anon/authenticated until policies exist.
-- ---------------------------------------------------------------------------
alter table public.profiles enable row level security;
alter table public.student_profiles enable row level security;
alter table public.instructor_profiles enable row level security;
alter table public.user_roles enable row level security;

revoke all on table public.profiles from anon, authenticated;
revoke all on table public.student_profiles from anon, authenticated;
revoke all on table public.instructor_profiles from anon, authenticated;
revoke all on table public.user_roles from anon, authenticated;
