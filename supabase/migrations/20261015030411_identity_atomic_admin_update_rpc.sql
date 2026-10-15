-- Phase 4B.5 — atomic admin identity updates (SECURITY INVOKER RPCs).
-- Forward-only. No service_role. No auth.users grants. No finance.
--
-- Purpose:
--   Update profiles + role-extension rows in one PostgreSQL transaction so a
--   failed extension write cannot leave profiles partially updated.
--
-- Security model:
--   SECURITY INVOKER — runs as the authenticated JWT role; existing RLS
--   policies and column grants still apply. is_admin() is checked up front
--   (helper remains SECURITY DEFINER as elsewhere).
--   Columns are hardcoded (no dynamic SQL / arbitrary table names).
--   EXECUTE granted only to authenticated; revoked from PUBLIC and anon.
--
-- Depends on:
--   20261013042527_identity_admin_update_grants.sql
--   20261015024008_profiles_admin_update_with_check_fix.sql

create or replace function public.admin_update_student_identity(
  p_student_number text,
  p_full_name text,
  p_phone text,
  p_city text,
  p_country text,
  p_date_of_birth date,
  p_status text
)
returns text
language plpgsql
security invoker
set search_path = public
as $$
declare
  v_user_id uuid;
  v_number text;
  v_country text;
begin
  if auth.uid() is null then
    raise exception 'Authentication required'
      using errcode = '42501';
  end if;

  if not public.is_admin() then
    raise exception 'Admin access required'
      using errcode = '42501';
  end if;

  if p_full_name is null or length(trim(p_full_name)) < 2 then
    raise exception 'Full name is required'
      using errcode = '22023';
  end if;

  if p_status is null
     or p_status not in ('active', 'suspended', 'inactive') then
    raise exception 'Invalid status'
      using errcode = '22023';
  end if;

  v_country := nullif(trim(coalesce(p_country, '')), '');
  if v_country is null then
    v_country := 'Somalia';
  end if;

  select sp.user_id, sp.student_number
    into v_user_id, v_number
  from public.student_profiles sp
  where sp.student_number = upper(trim(p_student_number));

  if v_user_id is null then
    return null;
  end if;

  update public.profiles
  set
    full_name = trim(p_full_name),
    phone = nullif(trim(coalesce(p_phone, '')), ''),
    city = nullif(trim(coalesce(p_city, '')), ''),
    country = v_country,
    date_of_birth = p_date_of_birth,
    status = p_status
  where id = v_user_id;

  if not found then
    raise exception 'Student profile row was not updated'
      using errcode = 'P0002';
  end if;

  update public.student_profiles
  set status = p_status
  where user_id = v_user_id;

  if not found then
    raise exception 'Student extension row was not updated'
      using errcode = 'P0002';
  end if;

  return v_number;
end;
$$;

create or replace function public.admin_update_instructor_identity(
  p_instructor_number text,
  p_full_name text,
  p_phone text,
  p_city text,
  p_country text,
  p_date_of_birth date,
  p_status text,
  p_specialization text,
  p_bio text
)
returns text
language plpgsql
security invoker
set search_path = public
as $$
declare
  v_user_id uuid;
  v_number text;
  v_country text;
begin
  if auth.uid() is null then
    raise exception 'Authentication required'
      using errcode = '42501';
  end if;

  if not public.is_admin() then
    raise exception 'Admin access required'
      using errcode = '42501';
  end if;

  if p_full_name is null or length(trim(p_full_name)) < 2 then
    raise exception 'Full name is required'
      using errcode = '22023';
  end if;

  if p_status is null
     or p_status not in ('active', 'suspended', 'inactive') then
    raise exception 'Invalid status'
      using errcode = '22023';
  end if;

  v_country := nullif(trim(coalesce(p_country, '')), '');
  if v_country is null then
    v_country := 'Somalia';
  end if;

  select ip.user_id, ip.instructor_number
    into v_user_id, v_number
  from public.instructor_profiles ip
  where ip.instructor_number = upper(trim(p_instructor_number));

  if v_user_id is null then
    return null;
  end if;

  update public.profiles
  set
    full_name = trim(p_full_name),
    phone = nullif(trim(coalesce(p_phone, '')), ''),
    city = nullif(trim(coalesce(p_city, '')), ''),
    country = v_country,
    date_of_birth = p_date_of_birth,
    status = p_status
  where id = v_user_id;

  if not found then
    raise exception 'Instructor profile row was not updated'
      using errcode = 'P0002';
  end if;

  update public.instructor_profiles
  set
    specialization = nullif(trim(coalesce(p_specialization, '')), ''),
    bio = nullif(trim(coalesce(p_bio, '')), ''),
    status = p_status
  where user_id = v_user_id;

  if not found then
    raise exception 'Instructor extension row was not updated'
      using errcode = 'P0002';
  end if;

  return v_number;
end;
$$;

comment on function public.admin_update_student_identity(
  text, text, text, text, text, date, text
) is
  'Atomic admin student identity update (SECURITY INVOKER). Hardcoded columns only.';

comment on function public.admin_update_instructor_identity(
  text, text, text, text, text, date, text, text, text
) is
  'Atomic admin instructor identity update (SECURITY INVOKER). Hardcoded columns only.';

revoke all on function public.admin_update_student_identity(
  text, text, text, text, text, date, text
) from public;
revoke all on function public.admin_update_student_identity(
  text, text, text, text, text, date, text
) from anon;

revoke all on function public.admin_update_instructor_identity(
  text, text, text, text, text, date, text, text, text
) from public;
revoke all on function public.admin_update_instructor_identity(
  text, text, text, text, text, date, text, text, text
) from anon;

grant execute on function public.admin_update_student_identity(
  text, text, text, text, text, date, text
) to authenticated;

grant execute on function public.admin_update_instructor_identity(
  text, text, text, text, text, date, text, text, text
) to authenticated;
