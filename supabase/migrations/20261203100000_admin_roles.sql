-- Admin staff roles and per-section permissions.
--
-- Everyone in the admin portal still holds the `admin` app role (user_roles). On top of
-- that each admin user has exactly one staff role (admin_staff → admin_roles). A role
-- grants a level per section: none | view | manage.
--
-- Sections: students, instructors, academics, courses, exams, finance, certificates,
--           reports, settings, users (staff accounts and roles).
--
-- Enforcement:
--   * App: sidebar, pages and every admin server action check the section level.
--   * Database: the money, certificate, settings and staff RPCs check it too (below), so a
--     Finance Officer cannot be bypassed by calling the API directly.
--   * Existing table RLS still uses is_admin(); per-section RLS is a follow-up.
--
-- Safety: every existing admin is given Super Admin, the last Super Admin cannot be
-- removed or downgraded, and nobody can change their own role. Only Super Admins manage
-- staff and roles (other roles can at most view them), so nobody can grant themselves
-- more access through a custom role.

create schema if not exists app_private;
revoke all on schema app_private from public, anon;
grant usage on schema app_private to authenticated;

create or replace function public.admin_sections()
returns text[]
language sql
immutable
as $$
  select array['students','instructors','academics','courses','exams','finance','certificates','reports','settings','users']::text[];
$$;

create table if not exists public.admin_roles (
  id uuid primary key default gen_random_uuid(),
  key text unique,
  name text not null,
  description text,
  is_system boolean not null default false,
  permissions jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  created_by uuid references public.profiles (id) on delete set null,
  constraint admin_roles_name_len check (char_length(btrim(name)) between 2 and 60),
  constraint admin_roles_permissions_object check (jsonb_typeof(permissions) = 'object')
);
create unique index if not exists admin_roles_name_ux on public.admin_roles (lower(btrim(name)));

create table if not exists public.admin_staff (
  user_id uuid primary key references public.profiles (id) on delete cascade,
  role_id uuid not null references public.admin_roles (id) on delete restrict,
  created_at timestamptz not null default now(),
  created_by uuid references public.profiles (id) on delete set null,
  updated_at timestamptz not null default now(),
  updated_by uuid references public.profiles (id) on delete set null
);
create index if not exists admin_staff_role_idx on public.admin_staff (role_id);

alter table public.admin_roles enable row level security;
alter table public.admin_staff enable row level security;

drop policy if exists admin_roles_admin_select on public.admin_roles;
create policy admin_roles_admin_select on public.admin_roles for select to authenticated using (public.is_admin());
drop policy if exists admin_staff_admin_select on public.admin_staff;
create policy admin_staff_admin_select on public.admin_staff for select to authenticated using (public.is_admin());

revoke all on public.admin_roles from anon, authenticated;
revoke all on public.admin_staff from anon, authenticated;
grant select on public.admin_roles to authenticated;
grant select on public.admin_staff to authenticated;

-- ---------------------------------------------------------------------------
-- Ready-made roles
-- ---------------------------------------------------------------------------
insert into public.admin_roles (key, name, description, is_system, permissions) values
  ('super_admin', 'Super Admin', 'Full access to everything, including staff and roles.', true,
   '{"students":"manage","instructors":"manage","academics":"manage","courses":"manage","exams":"manage","finance":"manage","certificates":"manage","reports":"manage","settings":"manage","users":"manage"}'),
  ('registrar', 'Registrar', 'Registers students and instructors, manages enrollment and certificates.', true,
   '{"students":"manage","instructors":"manage","academics":"view","courses":"view","exams":"view","finance":"view","certificates":"manage","reports":"view","settings":"none","users":"none"}'),
  ('finance_officer', 'Finance Officer', 'Fees, invoices, payments, receipts and scholarships.', true,
   '{"students":"view","instructors":"none","academics":"none","courses":"none","exams":"none","finance":"manage","certificates":"view","reports":"view","settings":"view","users":"none"}'),
  ('academic_officer', 'Academic Officer', 'Faculties, programs, courses, exams and results.', true,
   '{"students":"view","instructors":"view","academics":"manage","courses":"manage","exams":"manage","finance":"none","certificates":"view","reports":"view","settings":"none","users":"none"}'),
  ('viewer', 'Viewer', 'Can look at everything except settings and staff, but cannot change anything.', true,
   '{"students":"view","instructors":"view","academics":"view","courses":"view","exams":"view","finance":"view","certificates":"view","reports":"view","settings":"none","users":"none"}')
on conflict (key) do nothing;

-- Every current admin keeps full access.
insert into public.admin_staff (user_id, role_id)
select ur.user_id, (select id from public.admin_roles where key = 'super_admin')
  from public.user_roles ur
 where ur.role = 'admin'
on conflict (user_id) do nothing;

-- ---------------------------------------------------------------------------
-- Permission checks
-- ---------------------------------------------------------------------------
create or replace function public.admin_permission_level(p_section text)
returns text
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v_key text;
  v_level text;
begin
  if auth.uid() is null or not public.is_admin() then
    return 'none';
  end if;
  select r.key, r.permissions ->> p_section
    into v_key, v_level
    from public.admin_staff s
    join public.admin_roles r on r.id = s.role_id
   where s.user_id = auth.uid();
  if not found then
    return 'none';
  end if;
  if v_key = 'super_admin' then
    return 'manage';
  end if;
  if v_level in ('view', 'manage') then
    return v_level;
  end if;
  return 'none';
end;
$$;

create or replace function public.has_admin_permission(p_section text, p_level text default 'view')
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select case public.admin_permission_level(p_section)
    when 'manage' then true
    when 'view' then p_level = 'view'
    else false
  end;
$$;

create or replace function public.my_admin_permissions()
returns jsonb
language sql
stable
security definer
set search_path = public
as $$
  select coalesce(
    jsonb_object_agg(s, public.admin_permission_level(s)),
    '{}'::jsonb
  )
  from unnest(public.admin_sections()) as s;
$$;

-- Role summary for the signed-in admin (name and whether it is Super Admin).
create or replace function public.my_admin_role()
returns jsonb
language sql
stable
security definer
set search_path = public
as $$
  select jsonb_build_object('key', r.key, 'name', r.name)
    from public.admin_staff s join public.admin_roles r on r.id = s.role_id
   where s.user_id = auth.uid() and public.is_admin();
$$;
revoke all on function public.my_admin_role() from public, anon;
grant execute on function public.my_admin_role() to authenticated;

revoke all on function public.admin_permission_level(text) from public, anon;
revoke all on function public.has_admin_permission(text, text) from public, anon;
revoke all on function public.my_admin_permissions() from public, anon;
grant execute on function public.admin_permission_level(text) to authenticated;
grant execute on function public.has_admin_permission(text, text) to authenticated;
grant execute on function public.my_admin_permissions() to authenticated;

-- ---------------------------------------------------------------------------
-- Roles and staff management (section "users")
-- ---------------------------------------------------------------------------
create or replace function app_private.is_super_admin()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select public.is_admin() and exists (
    select 1 from public.admin_staff s join public.admin_roles r on r.id = s.role_id
     where s.user_id = auth.uid() and r.key = 'super_admin'
  );
$$;

create or replace function app_private.validate_permissions(p jsonb)
returns jsonb
language plpgsql
immutable
as $$
declare
  v_out jsonb := '{}'::jsonb;
  s text;
  v text;
begin
  if p is null or jsonb_typeof(p) <> 'object' then
    raise exception 'Permissions must be an object.';
  end if;
  for s in select jsonb_object_keys(p) loop
    if not (s = any (public.admin_sections())) then
      raise exception 'Unknown section: %', s;
    end if;
  end loop;
  foreach s in array public.admin_sections() loop
    v := coalesce(p ->> s, 'none');
    if v not in ('none', 'view', 'manage') then
      raise exception 'Invalid level for %: %', s, v;
    end if;
    if s = 'users' and v = 'manage' then
      raise exception 'Only the Super Admin role can manage staff and roles. Choose View or No access for Staff & roles.';
    end if;
    v_out := v_out || jsonb_build_object(s, v);
  end loop;
  return v_out;
end;
$$;

create or replace function public.admin_save_role(
  p_role_id uuid,
  p_name text,
  p_description text,
  p_permissions jsonb
)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_name text := btrim(coalesce(p_name, ''));
  v_desc text := nullif(btrim(coalesce(p_description, '')), '');
  v_perms jsonb := app_private.validate_permissions(p_permissions);
  v_role record;
  v_id uuid;
begin
  if not app_private.is_super_admin() then
    raise exception 'Only a Super Admin can manage roles.' using errcode = '42501';
  end if;
  if char_length(v_name) < 2 or char_length(v_name) > 60 then
    raise exception 'Role name must be 2–60 characters.';
  end if;
  if v_desc is not null and char_length(v_desc) > 200 then
    raise exception 'Description must be 200 characters or fewer.';
  end if;

  if p_role_id is null then
    insert into public.admin_roles (name, description, permissions, is_system, created_by)
    values (v_name, v_desc, v_perms, false, auth.uid())
    returning id into v_id;
    return v_id;
  end if;

  select * into v_role from public.admin_roles where id = p_role_id for update;
  if not found then
    raise exception 'Role not found.';
  end if;
  if v_role.key = 'super_admin' then
    raise exception 'The Super Admin role always has full access and cannot be changed.';
  end if;
  update public.admin_roles
     set name = case when is_system then name else v_name end,
         description = v_desc,
         permissions = v_perms,
         updated_at = now()
   where id = p_role_id;
  return p_role_id;
exception
  when unique_violation then
    raise exception 'A role with this name already exists.';
end;
$$;

create or replace function public.admin_delete_role(p_role_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_role record;
begin
  if not app_private.is_super_admin() then
    raise exception 'Only a Super Admin can manage roles.' using errcode = '42501';
  end if;
  select * into v_role from public.admin_roles where id = p_role_id;
  if not found then
    raise exception 'Role not found.';
  end if;
  if v_role.is_system then
    raise exception 'Ready-made roles cannot be deleted.';
  end if;
  if exists (select 1 from public.admin_staff where role_id = p_role_id) then
    raise exception 'This role is still given to staff. Move them to another role first.';
  end if;
  delete from public.admin_roles where id = p_role_id;
end;
$$;

create or replace function app_private.other_super_admins(p_except uuid)
returns integer
language sql
stable
security definer
set search_path = public
as $$
  select count(*)::integer
    from public.admin_staff s
    join public.admin_roles r on r.id = s.role_id
    join public.user_roles ur on ur.user_id = s.user_id and ur.role = 'admin'
    join public.profiles p on p.id = s.user_id
   where r.key = 'super_admin'
     and s.user_id <> p_except
     and coalesce(p.status, 'active') = 'active';
$$;

create or replace function public.admin_set_staff_role(p_user_id uuid, p_role_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_current_key text;
  v_new_key text;
begin
  if not app_private.is_super_admin() then
    raise exception 'Only a Super Admin can manage staff.' using errcode = '42501';
  end if;
  if p_user_id = auth.uid() then
    raise exception 'You cannot change your own role. Ask another Super Admin.';
  end if;
  if not exists (select 1 from public.user_roles where user_id = p_user_id and role = 'admin') then
    raise exception 'This person is not an admin user.';
  end if;
  select key into v_new_key from public.admin_roles where id = p_role_id;
  if not found then
    raise exception 'Role not found.';
  end if;
  select r.key into v_current_key
    from public.admin_staff s join public.admin_roles r on r.id = s.role_id
   where s.user_id = p_user_id;
  if v_current_key = 'super_admin' and v_new_key is distinct from 'super_admin'
     and app_private.other_super_admins(p_user_id) = 0 then
    raise exception 'This is the last Super Admin. Make someone else Super Admin first.';
  end if;

  insert into public.admin_staff (user_id, role_id, created_by, updated_by)
  values (p_user_id, p_role_id, auth.uid(), auth.uid())
  on conflict (user_id) do update
    set role_id = excluded.role_id, updated_at = now(), updated_by = auth.uid();
end;
$$;

create or replace function public.admin_remove_staff(p_user_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_key text;
begin
  if not app_private.is_super_admin() then
    raise exception 'Only a Super Admin can manage staff.' using errcode = '42501';
  end if;
  if p_user_id = auth.uid() then
    raise exception 'You cannot remove your own admin access.';
  end if;
  select r.key into v_key
    from public.admin_staff s join public.admin_roles r on r.id = s.role_id
   where s.user_id = p_user_id;
  if v_key = 'super_admin' and app_private.other_super_admins(p_user_id) = 0 then
    raise exception 'This is the last Super Admin and cannot be removed.';
  end if;
  delete from public.admin_staff where user_id = p_user_id;
  delete from public.user_roles where user_id = p_user_id and role = 'admin';
end;
$$;

revoke all on function public.admin_save_role(uuid, text, text, jsonb) from public, anon;
revoke all on function public.admin_delete_role(uuid) from public, anon;
revoke all on function public.admin_set_staff_role(uuid, uuid) from public, anon;
revoke all on function public.admin_remove_staff(uuid) from public, anon;
grant execute on function public.admin_save_role(uuid, text, text, jsonb) to authenticated;
grant execute on function public.admin_delete_role(uuid) to authenticated;
grant execute on function public.admin_set_staff_role(uuid, uuid) to authenticated;
grant execute on function public.admin_remove_staff(uuid) to authenticated;
revoke all on function app_private.validate_permissions(jsonb) from public, anon;
revoke all on function app_private.other_super_admins(uuid) from public, anon;
revoke all on function app_private.is_super_admin() from public, anon;
grant execute on function app_private.is_super_admin() to authenticated;
grant execute on function app_private.validate_permissions(jsonb) to authenticated;

-- ---------------------------------------------------------------------------
-- Guard the existing sensitive RPCs with a section check.
-- Each original moves to app_private (not exposed by the API) unchanged; a public
-- function with the same name, arguments and security mode checks the permission
-- first and then calls it.
-- ---------------------------------------------------------------------------
do $guard$
declare
  g record;
  f record;
  v_call_args text;
  v_body text;
begin
  for g in
    select * from (values
      ('admin_record_manual_payment', 'finance', 'manage', 'record payments'),
      ('admin_void_payment', 'finance', 'manage', 'void payments'),
      ('admin_grant_discount', 'finance', 'manage', 'give scholarships'),
      ('admin_revoke_discount', 'finance', 'manage', 'revoke scholarships'),
      ('admin_generate_invoices', 'finance', 'manage', 'generate invoices'),
      ('refresh_overdue_invoices', 'finance', 'view', 'view finance'),
      ('admin_issue_certificate', 'certificates', 'manage', 'issue certificates'),
      ('admin_revoke_certificate', 'certificates', 'manage', 'revoke certificates'),
      ('admin_update_setting', 'settings', 'manage', 'change settings')
    ) as t(fname, section, lvl, what)
  loop
    -- Already guarded (migration re-run): skip.
    if exists (
      select 1 from pg_proc p join pg_namespace n on n.oid = p.pronamespace
       where n.nspname = 'app_private' and p.proname = g.fname
    ) then
      continue;
    end if;

    select p.oid, p.prosecdef, p.pronargs,
           pg_get_function_arguments(p.oid) as args,
           pg_get_function_identity_arguments(p.oid) as idargs,
           pg_get_function_result(p.oid) as res
      into f
      from pg_proc p join pg_namespace n on n.oid = p.pronamespace
     where n.nspname = 'public' and p.proname = g.fname;
    if not found then
      raise exception 'Function % not found', g.fname;
    end if;

    execute format('alter function public.%I(%s) set schema app_private', g.fname, f.idargs);
    execute format('revoke all on function app_private.%I(%s) from public, anon', g.fname, f.idargs);
    if not f.prosecdef then
      -- An invoker wrapper runs as the caller, who must be able to run the original.
      execute format('grant execute on function app_private.%I(%s) to authenticated', g.fname, f.idargs);
    else
      execute format('revoke all on function app_private.%I(%s) from authenticated', g.fname, f.idargs);
    end if;

    select string_agg('$' || i, ', ') into v_call_args from generate_series(1, f.pronargs) i;
    v_call_args := coalesce(v_call_args, '');

    v_body := format(
      'begin
         if not public.has_admin_permission(%L, %L) then
           raise exception %L using errcode = %L;
         end if;
         %s
       end;',
      g.section, g.lvl,
      'You do not have permission to ' || g.what || '.', '42501',
      case when f.res = 'void'
        then format('perform app_private.%I(%s); return;', g.fname, v_call_args)
        else format('return app_private.%I(%s);', g.fname, v_call_args)
      end
    );

    execute format(
      'create function public.%I(%s) returns %s language plpgsql %s set search_path = public, app_private as $fn$ %s $fn$',
      g.fname, f.args, f.res,
      case when f.prosecdef then 'security definer' else 'security invoker' end,
      v_body
    );
    execute format('revoke all on function public.%I(%s) from public, anon', g.fname, f.idargs);
    execute format('grant execute on function public.%I(%s) to authenticated', g.fname, f.idargs);
  end loop;
end
$guard$;
