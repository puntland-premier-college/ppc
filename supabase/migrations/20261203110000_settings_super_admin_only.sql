-- College settings (college details, payment methods, certificate text) can only be
-- changed by a Super Admin. Payment methods decide where students send money, so a
-- wrong merchant or bank number is a fraud risk; the other two are the college's
-- official identity. Other roles may at most view them.
--
-- * admin_update_setting: requires Super Admin (was: settings:manage).
-- * Roles: "settings" can no longer be set to manage on any role except Super Admin;
--   existing custom roles with settings:manage are lowered to view.

create or replace function public.admin_update_setting(p_key text, p_value jsonb)
returns jsonb
language plpgsql
security definer
set search_path = public, app_private
as $fn$
begin
  if not app_private.is_super_admin() then
    raise exception 'Only a Super Admin can change college settings.' using errcode = '42501';
  end if;
  return app_private.admin_update_setting(p_key, p_value);
end;
$fn$;
revoke all on function public.admin_update_setting(text, jsonb) from public, anon;
grant execute on function public.admin_update_setting(text, jsonb) to authenticated;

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
    if s = 'settings' and v = 'manage' then
      raise exception 'Only the Super Admin role can change college settings. Choose View or No access for College settings.';
    end if;
    v_out := v_out || jsonb_build_object(s, v);
  end loop;
  return v_out;
end;
$$;

update public.admin_roles
   set permissions = jsonb_set(permissions, '{settings}', '"view"'),
       updated_at = now()
 where coalesce(key, '') <> 'super_admin'
   and permissions ->> 'settings' = 'manage';
