-- College-wide settings managed from Admin → Settings.
--
-- One row per section (key), value is a JSON object validated by the app and by
-- admin_update_setting(). New sections are added by allowing a new key; no table change.
-- Every change is kept in app_settings_history (who, when, old and new value).
--
-- Read access:
--   * authenticated users read every section (students need payment methods; receipts and
--     certificates need college details). Settings never hold secrets.
--   * anon reads only the public "college" section (website contact, /verify page).
-- Write access: admins only, and only through admin_update_setting().

create table if not exists public.app_settings (
  key text primary key,
  value jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now(),
  updated_by uuid references public.profiles (id) on delete set null,
  constraint app_settings_key_check check (key in ('college', 'payments', 'certificates')),
  constraint app_settings_value_object check (jsonb_typeof(value) = 'object')
);

create table if not exists public.app_settings_history (
  id bigint generated always as identity primary key,
  key text not null,
  old_value jsonb,
  new_value jsonb not null,
  changed_at timestamptz not null default now(),
  changed_by uuid references public.profiles (id) on delete set null
);
create index if not exists app_settings_history_key_idx on public.app_settings_history (key, changed_at desc);

alter table public.app_settings enable row level security;
alter table public.app_settings_history enable row level security;

drop policy if exists app_settings_select_authenticated on public.app_settings;
create policy app_settings_select_authenticated
  on public.app_settings for select to authenticated
  using (true);

drop policy if exists app_settings_select_public_college on public.app_settings;
create policy app_settings_select_public_college
  on public.app_settings for select to anon
  using (key = 'college');

drop policy if exists app_settings_history_admin_select on public.app_settings_history;
create policy app_settings_history_admin_select
  on public.app_settings_history for select to authenticated
  using (public.is_admin());

revoke all on public.app_settings from anon, authenticated;
revoke all on public.app_settings_history from anon, authenticated;
grant select on public.app_settings to anon, authenticated;
grant select on public.app_settings_history to authenticated;

create or replace function public.admin_update_setting(p_key text, p_value jsonb)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_old jsonb;
begin
  if not public.is_admin() then
    raise exception 'Admin access required.' using errcode = '42501';
  end if;
  if p_key not in ('college', 'payments', 'certificates') then
    raise exception 'Unknown settings section.';
  end if;
  if p_value is null or jsonb_typeof(p_value) <> 'object' then
    raise exception 'Settings must be an object.';
  end if;
  if length(p_value::text) > 20000 then
    raise exception 'Settings are too large.';
  end if;

  select value into v_old from public.app_settings where key = p_key for update;

  insert into public.app_settings (key, value, updated_at, updated_by)
  values (p_key, p_value, now(), auth.uid())
  on conflict (key) do update
    set value = excluded.value, updated_at = now(), updated_by = auth.uid();

  if v_old is distinct from p_value then
    insert into public.app_settings_history (key, old_value, new_value, changed_by)
    values (p_key, v_old, p_value, auth.uid());
  end if;

  return jsonb_build_object('key', p_key, 'updatedAt', now());
end;
$$;

revoke all on function public.admin_update_setting(text, jsonb) from public, anon;
grant execute on function public.admin_update_setting(text, jsonb) to authenticated;
