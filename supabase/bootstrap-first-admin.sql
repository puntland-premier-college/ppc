-- Make the first Super Admin in a NEW Supabase project (run once).
--
-- 1. Supabase dashboard → Authentication → Users → "Add user" → "Create new user":
--    enter the admin's email and a password, and tick "Auto Confirm User".
-- 2. Supabase dashboard → SQL Editor → paste this file, change the two values below, Run.
--
-- It creates the profile, gives the account the admin portal role and the Super Admin
-- staff role. Running it again for the same email changes nothing.

do $$
declare
  v_email text := 'admin@example.com';        -- ← the email you used in step 1
  v_name  text := 'PPC Administrator';        -- ← the name shown in the portal
  v_uid uuid;
  v_role uuid;
begin
  select id into v_uid from auth.users where lower(email) = lower(v_email);
  if v_uid is null then
    raise exception 'No Supabase user with email %. Create it under Authentication → Users first.', v_email;
  end if;

  insert into public.profiles (id, full_name, email, status)
  values (v_uid, v_name, lower(v_email), 'active')
  on conflict (id) do update set full_name = excluded.full_name, status = 'active';

  insert into public.user_roles (user_id, role)
  select v_uid, 'admin'
  where not exists (select 1 from public.user_roles where user_id = v_uid and role = 'admin');

  select id into v_role from public.admin_roles where key = 'super_admin';
  insert into public.admin_staff (user_id, role_id)
  values (v_uid, v_role)
  on conflict (user_id) do update set role_id = excluded.role_id;

  raise notice 'Done: % is now a Super Admin.', v_email;
end $$;
