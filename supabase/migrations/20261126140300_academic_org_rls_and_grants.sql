-- PPC Phase 2 — RLS + authenticated grants for academic org + redesigned years.
-- Mirrors existing admin write grant pattern (RLS is_admin + column grants).
-- NOT APPLIED: keep unapplied until explicit Cloud approval.
--
-- Out of scope: anon, hard DELETE on faculties/departments/years, service_role exposure.

-- ---------------------------------------------------------------------------
-- RLS enable (new tables)
-- ---------------------------------------------------------------------------
alter table public.faculties enable row level security;
alter table public.departments enable row level security;
alter table public.program_courses enable row level security;

-- Supabase may auto-grant table privileges to anon/authenticated on CREATE.
-- Lock down to match Stage 2 academic tables before issuing precise grants.
revoke all on table public.faculties from anon, authenticated;
revoke all on table public.departments from anon, authenticated;
revoke all on table public.program_courses from anon, authenticated;

-- ---------------------------------------------------------------------------
-- faculties
-- ---------------------------------------------------------------------------
create policy faculties_select_authenticated
  on public.faculties
  for select
  to authenticated
  using (true);

create policy faculties_admin_insert
  on public.faculties
  for insert
  to authenticated
  with check (public.is_admin());

create policy faculties_admin_update
  on public.faculties
  for update
  to authenticated
  using (public.is_admin())
  with check (public.is_admin());

grant select on table public.faculties to authenticated;
grant insert (code, name, description, status) on table public.faculties to authenticated;
grant update (code, name, description, status) on table public.faculties to authenticated;

-- ---------------------------------------------------------------------------
-- departments
-- ---------------------------------------------------------------------------
create policy departments_select_authenticated
  on public.departments
  for select
  to authenticated
  using (true);

create policy departments_admin_insert
  on public.departments
  for insert
  to authenticated
  with check (public.is_admin());

create policy departments_admin_update
  on public.departments
  for update
  to authenticated
  using (public.is_admin())
  with check (public.is_admin());

grant select on table public.departments to authenticated;
grant insert (faculty_id, code, name, description, status)
  on table public.departments to authenticated;
grant update (faculty_id, code, name, description, status)
  on table public.departments to authenticated;

-- ---------------------------------------------------------------------------
-- program_courses
-- ---------------------------------------------------------------------------
create policy program_courses_select_authenticated
  on public.program_courses
  for select
  to authenticated
  using (true);

create policy program_courses_admin_insert
  on public.program_courses
  for insert
  to authenticated
  with check (public.is_admin());

create policy program_courses_admin_update
  on public.program_courses
  for update
  to authenticated
  using (public.is_admin())
  with check (public.is_admin());

create policy program_courses_admin_delete
  on public.program_courses
  for delete
  to authenticated
  using (public.is_admin());

grant select on table public.program_courses to authenticated;
grant insert (program_id, course_id, is_required, sort_order)
  on table public.program_courses to authenticated;
grant update (is_required, sort_order)
  on table public.program_courses to authenticated;
grant delete on table public.program_courses to authenticated;

-- ---------------------------------------------------------------------------
-- programs.department_id + redesigned academic_years grants
-- ---------------------------------------------------------------------------
-- Existing programs INSERT grant omitted department_id; create requires it.
grant insert (department_id) on table public.programs to authenticated;
grant update (department_id) on table public.programs to authenticated;

-- Prior grants referenced program_id / year_number (dropped). Re-grant calendar columns.
grant insert (name, start_date, end_date, status)
  on table public.academic_years
  to authenticated;

grant update (name, start_date, end_date, status)
  on table public.academic_years
  to authenticated;

-- Offerings now require program_id (global years no longer imply program).
grant insert (program_id) on table public.course_offerings to authenticated;
grant update (program_id) on table public.course_offerings to authenticated;
