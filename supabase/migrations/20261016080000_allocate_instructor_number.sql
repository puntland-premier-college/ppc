-- Race-safe automatic instructor_number allocation (parity with student allocator).
-- Forward-only. Not applied by this task — requires explicit Local/Cloud approval.
--
-- Format: INS-YYYY-nnn (year from Africa/Mogadishu clock; sequence padded to ≥3 digits).
-- Concurrency: per-year row lock via INSERT … ON CONFLICT DO UPDATE RETURNING.
-- Gaps after failed provisions are intentional (never reuse allocated values).
-- EXECUTE: service_role only (provisioning pipeline). No anon/authenticated.

create table if not exists public.instructor_number_counters (
  year integer primary key check (year >= 2000 and year <= 2100),
  last_value integer not null check (last_value >= 0),
  updated_at timestamptz not null default now()
);

comment on table public.instructor_number_counters is
  'Per-year allocator for official instructor_number values (INS-YYYY-nnn).';

alter table public.instructor_number_counters enable row level security;

revoke all on table public.instructor_number_counters from public;
revoke all on table public.instructor_number_counters from anon, authenticated;
-- No anon/authenticated policies: deny by default. service_role bypasses RLS.
grant all on table public.instructor_number_counters to service_role;

-- Seed counters from existing instructor_profiles so new allocations cannot collide.
insert into public.instructor_number_counters (year, last_value)
select
  substring(ip.instructor_number from 5 for 4)::integer as year,
  max(substring(ip.instructor_number from 10)::integer) as last_value
from public.instructor_profiles ip
where ip.instructor_number ~ '^INS-[0-9]{4}-[0-9]{3,}$'
group by 1
on conflict (year) do update
set
  last_value = greatest(
    public.instructor_number_counters.last_value,
    excluded.last_value
  ),
  updated_at = now();

create or replace function public.allocate_next_instructor_number()
returns text
language plpgsql
security definer
set search_path = public
as $$
declare
  v_year integer;
  v_next integer;
  v_number text;
begin
  v_year := extract(year from (timezone('Africa/Mogadishu', now())))::integer;

  insert into public.instructor_number_counters as c (year, last_value)
  values (v_year, 1)
  on conflict (year) do update
  set
    last_value = c.last_value + 1,
    updated_at = now()
  returning c.last_value into v_next;

  v_number :=
    'INS-'
    || v_year::text
    || '-'
    || lpad(v_next::text, greatest(3, length(v_next::text)), '0');

  return v_number;
end;
$$;

comment on function public.allocate_next_instructor_number() is
  'Atomically allocate the next official instructor_number (INS-YYYY-nnn) for the Mogadishu calendar year.';

revoke all on function public.allocate_next_instructor_number() from public;
revoke all on function public.allocate_next_instructor_number() from anon, authenticated;
grant execute on function public.allocate_next_instructor_number() to service_role;
