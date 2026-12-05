-- New Supabase projects no longer give the API roles table privileges by default
-- (default ACL for tables created by postgres is only Dxtm for anon/authenticated/
-- service_role). Older projects and the local stack granted everything, and the
-- migrations were written against that: they grant anon/authenticated explicitly but
-- rely on the default for service_role.
--
-- On a new cloud project this left service_role without SELECT/INSERT on most tables,
-- so server-side account provisioning failed ("Failed to create profile.").
--
-- This makes any project match the privileges the platform was built and tested with.
-- service_role is server-only and bypasses RLS; anon/authenticated stay explicit.

-- Server-side (service_role) access to everything in public, now and in the future.
grant select, insert, update, delete, truncate, references, trigger
  on all tables in schema public to service_role;
grant usage, select, update on all sequences in schema public to service_role;
grant execute on all functions in schema public to service_role;

alter default privileges for role postgres in schema public
  grant select, insert, update, delete, truncate, references, trigger on tables to service_role;
alter default privileges for role postgres in schema public
  grant usage, select, update on sequences to service_role;
alter default privileges for role postgres in schema public
  grant execute on functions to service_role;

-- Signed-in users read user_roles through RLS (policy user_roles_admin_select);
-- the old default grant provided this SELECT.
grant select on public.user_roles to authenticated;
