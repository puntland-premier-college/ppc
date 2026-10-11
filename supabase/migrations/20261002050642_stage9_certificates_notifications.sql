-- PPC Stage 9 — Certificates + Notifications
-- Tables: certificates, notifications
-- Preserves Stages 1–8. No seed data. No RLS policies.
-- Reuses public.set_updated_at() from Stage 1.
--
-- Certificates are PROGRAM-LEVEL (via enrollment), not course/lesson.
-- Notifications are USER-LEVEL (via profiles). Polymorphic reference_id has no FK.

-- ===========================================================================
-- PART A — certificates
-- ===========================================================================
create table public.certificates (
  id uuid primary key default gen_random_uuid(),
  certificate_number text not null unique,
  student_id uuid not null
    references public.student_profiles (user_id) on delete restrict,
  enrollment_id uuid not null
    references public.enrollments (id) on delete restrict,
  issued_date date not null default current_date,
  status text not null default 'issued'
    check (status in ('issued', 'revoked')),
  certificate_url text,
  verification_code text not null unique,
  revoked_at timestamptz,
  revocation_reason text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- One active (issued) certificate per enrollment; revoked history allowed
create unique index certificates_enrollment_issued_ux
  on public.certificates (enrollment_id)
  where status = 'issued';

create index certificates_student_id_idx on public.certificates (student_id);
create index certificates_enrollment_id_idx on public.certificates (enrollment_id);
create index certificates_status_idx on public.certificates (status);
create index certificates_issued_date_idx on public.certificates (issued_date);
-- certificate_number and verification_code UNIQUE already indexed

create trigger certificates_set_updated_at
  before update on public.certificates
  for each row
  execute function public.set_updated_at();

comment on table public.certificates is 'Program-level certificates issued against completed enrollments.';
comment on column public.certificates.verification_code is 'Unique public verification token; app verify page comes later.';
comment on column public.certificates.certificate_number is 'Human-readable unique number (e.g. PPC-CERT-2026-000001); app generates values.';

-- student_id must match enrollment.student_id
create or replace function public.enforce_certificate_student_consistency()
returns trigger
language plpgsql
as $$
declare
  v_enrollment_student_id uuid;
begin
  select e.student_id
  into v_enrollment_student_id
  from public.enrollments e
  where e.id = new.enrollment_id;

  if not found then
    raise exception 'enrollment % not found', new.enrollment_id;
  end if;

  if new.student_id is distinct from v_enrollment_student_id then
    raise exception
      'certificate student_id % does not match enrollment % student_id %',
      new.student_id, new.enrollment_id, v_enrollment_student_id;
  end if;

  return new;
end;
$$;

create trigger certificates_student_consistency
  before insert or update of student_id, enrollment_id
  on public.certificates
  for each row
  execute function public.enforce_certificate_student_consistency();

-- Issued (and revoked history) require a completed program enrollment
create or replace function public.enforce_certificate_enrollment_completed()
returns trigger
language plpgsql
as $$
declare
  v_enrollment_status text;
begin
  select e.status
  into v_enrollment_status
  from public.enrollments e
  where e.id = new.enrollment_id;

  if not found then
    raise exception 'enrollment % not found', new.enrollment_id;
  end if;

  if v_enrollment_status is distinct from 'completed' then
    raise exception
      'certificate for enrollment % requires enrollment status completed (found %)',
      new.enrollment_id, v_enrollment_status;
  end if;

  return new;
end;
$$;

create trigger certificates_enrollment_completed
  before insert or update of enrollment_id, status
  on public.certificates
  for each row
  execute function public.enforce_certificate_enrollment_completed();

alter table public.certificates enable row level security;
revoke all on table public.certificates from anon, authenticated;

-- ===========================================================================
-- PART B — notifications
-- ===========================================================================
create table public.notifications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null
    references public.profiles (id) on delete cascade,
  title text not null,
  message text not null,
  type text not null default 'general'
    check (
      type in (
        'general',
        'announcement',
        'assignment',
        'exam',
        'result',
        'live_class',
        'certificate',
        'payment',
        'system'
      )
    ),
  reference_type text,
  reference_id uuid,
  is_read boolean not null default false,
  read_at timestamptz,
  created_at timestamptz not null default now(),
  constraint notifications_read_consistency check (
    (is_read = false and read_at is null)
    or (is_read = true and read_at is not null)
  )
);

-- Composite covers user_id as leading column (common unread inbox query)
create index notifications_user_unread_created_idx
  on public.notifications (user_id, is_read, created_at desc);
create index notifications_created_at_idx on public.notifications (created_at);
create index notifications_is_read_idx on public.notifications (is_read);

comment on table public.notifications is 'User-facing notifications; polymorphic reference_type/reference_id are app-level only.';
comment on column public.notifications.reference_id is 'Polymorphic target id; no FK by design.';

alter table public.notifications enable row level security;
revoke all on table public.notifications from anon, authenticated;
