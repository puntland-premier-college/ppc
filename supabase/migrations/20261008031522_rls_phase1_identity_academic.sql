-- PPC RLS Phase 1 — Identity & Academic Foundation
-- Policies only for 9 tables. No schema/trigger/constraint changes.
-- Does NOT cover finance, certificates, assignments, exams, attendance,
-- lesson progress, learning content, or enrollments (later phases).
--
-- Privilege baseline from Stages 1–10 remains:
--   RLS enabled; anon/authenticated table privileges revoked.
-- This migration does NOT grant table privileges.
--
-- Recursion safeguard: role helpers are SECURITY DEFINER and read
-- user_roles with search_path = public, bypassing RLS on user_roles.

-- ===========================================================================
-- PART 1 — Role helpers (no existing has_role / is_* helpers found)
-- ===========================================================================
create or replace function public.has_role(target_role text)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.user_roles ur
    where ur.user_id = auth.uid()
      and ur.role = target_role
  );
$$;

create or replace function public.is_admin()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select public.has_role('admin');
$$;

create or replace function public.is_instructor()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select public.has_role('instructor');
$$;

create or replace function public.is_student()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select public.has_role('student');
$$;

-- Enrollment-aware offering visibility (SECURITY DEFINER so enrollments RLS
-- without policies does not block the check in Phase 1).
create or replace function public.student_can_view_course_offering(p_offering_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.course_offerings co
    join public.semesters s on s.id = co.semester_id
    join public.academic_years ay on ay.id = s.academic_year_id
    join public.enrollments e
      on e.student_id = auth.uid()
     and e.program_id = ay.program_id
     and e.status in ('pending', 'active', 'completed')
     and (
       (e.semester_id is not null and e.semester_id = co.semester_id)
       or (
         e.semester_id is null
         and e.academic_year_id is not null
         and e.academic_year_id = ay.id
       )
       or (e.academic_year_id is null and e.semester_id is null)
     )
    where co.id = p_offering_id
      and co.status in ('planned', 'active', 'completed')
  );
$$;

comment on function public.has_role(text) is
  'True if auth.uid() has the given role in user_roles. SECURITY DEFINER avoids RLS recursion.';
comment on function public.student_can_view_course_offering(uuid) is
  'True if the current student enrollment matches the offering academic path.';

-- Helpers are for policy evaluation (and authenticated callers). Not for anon.
revoke all on function public.has_role(text) from public;
revoke all on function public.is_admin() from public;
revoke all on function public.is_instructor() from public;
revoke all on function public.is_student() from public;
revoke all on function public.student_can_view_course_offering(uuid) from public;

grant execute on function public.has_role(text) to authenticated, service_role;
grant execute on function public.is_admin() to authenticated, service_role;
grant execute on function public.is_instructor() to authenticated, service_role;
grant execute on function public.is_student() to authenticated, service_role;
grant execute on function public.student_can_view_course_offering(uuid) to authenticated, service_role;

-- ===========================================================================
-- PART 2 — profiles
-- ===========================================================================
-- Own SELECT
create policy profiles_select_own
  on public.profiles
  for select
  to authenticated
  using (id = auth.uid());

-- Own UPDATE: row must belong to caller. Immutable id/status for non-admins
-- is enforced by profiles_enforce_immutable_identity_fields (BEFORE UPDATE).
create policy profiles_update_own
  on public.profiles
  for update
  to authenticated
  using (id = auth.uid())
  with check (id = auth.uid());

-- Admin SELECT all
create policy profiles_admin_select
  on public.profiles
  for select
  to authenticated
  using (public.is_admin());

-- Admin UPDATE any row; WITH CHECK keeps id = existing row identity by
-- requiring the row's id still reference an auth user (PK reassignment to a
-- non-user is blocked). Full PK reassignment across users remains a known
-- Postgres RLS limitation without triggers/column grants.
create policy profiles_admin_update
  on public.profiles
  for update
  to authenticated
  using (public.is_admin())
  with check (
    public.is_admin()
    and exists (select 1 from auth.users u where u.id = profiles.id)
  );

-- Non-admin: NEW.id/NEW.status must equal OLD (blocks self-reactivation).
-- Admin: pass through (status changes allowed via admin RLS policy).
-- Invoker function; is_admin() is already SECURITY DEFINER.
create or replace function public.enforce_profile_immutable_identity_fields()
returns trigger
language plpgsql
as $$
begin
  if public.is_admin() then
    return new;
  end if;

  if new.id is distinct from old.id
     or new.status is distinct from old.status then
    raise exception
      'non-admin users cannot change profiles.id or profiles.status';
  end if;

  return new;
end;
$$;

create trigger profiles_enforce_immutable_identity_fields
  before update on public.profiles
  for each row
  execute function public.enforce_profile_immutable_identity_fields();

revoke all on function public.enforce_profile_immutable_identity_fields() from public;

-- ===========================================================================
-- PART 3 — student_profiles
-- ===========================================================================
create policy student_profiles_select_own
  on public.student_profiles
  for select
  to authenticated
  using (user_id = auth.uid());

create policy student_profiles_admin_select
  on public.student_profiles
  for select
  to authenticated
  using (public.is_admin());

create policy student_profiles_admin_insert
  on public.student_profiles
  for insert
  to authenticated
  with check (public.is_admin());

-- Admin update; user_id must continue to reference a profile (blocks orphaned ids).
create policy student_profiles_admin_update
  on public.student_profiles
  for update
  to authenticated
  using (public.is_admin())
  with check (
    public.is_admin()
    and exists (select 1 from public.profiles p where p.id = student_profiles.user_id)
  );

-- No student INSERT/UPDATE/DELETE policies (student_number/status protected).

-- ===========================================================================
-- PART 4 — instructor_profiles
-- ===========================================================================
create policy instructor_profiles_select_own
  on public.instructor_profiles
  for select
  to authenticated
  using (user_id = auth.uid());

create policy instructor_profiles_admin_select
  on public.instructor_profiles
  for select
  to authenticated
  using (public.is_admin());

create policy instructor_profiles_admin_insert
  on public.instructor_profiles
  for insert
  to authenticated
  with check (public.is_admin());

create policy instructor_profiles_admin_update
  on public.instructor_profiles
  for update
  to authenticated
  using (public.is_admin())
  with check (
    public.is_admin()
    and exists (select 1 from public.profiles p where p.id = instructor_profiles.user_id)
  );

-- No instructor UPDATE policy (instructor_number/status protected).

-- ===========================================================================
-- PART 5 — user_roles (security-sensitive)
-- ===========================================================================
-- Admin read only. No client INSERT/UPDATE/DELETE.
-- Role checks use SECURITY DEFINER helpers (bypass RLS → no recursion).
create policy user_roles_admin_select
  on public.user_roles
  for select
  to authenticated
  using (public.is_admin());

-- ===========================================================================
-- PART 6 — programs
-- ===========================================================================
create policy programs_select_active
  on public.programs
  for select
  to authenticated
  using (
    status = 'active'
    and (public.is_student() or public.is_instructor())
  );

create policy programs_admin_select
  on public.programs
  for select
  to authenticated
  using (public.is_admin());

create policy programs_admin_insert
  on public.programs
  for insert
  to authenticated
  with check (public.is_admin());

create policy programs_admin_update
  on public.programs
  for update
  to authenticated
  using (public.is_admin())
  with check (public.is_admin());

-- ===========================================================================
-- PART 7 — academic_years
-- ===========================================================================
create policy academic_years_select_active_related
  on public.academic_years
  for select
  to authenticated
  using (
    status = 'active'
    and (public.is_student() or public.is_instructor())
    and exists (
      select 1
      from public.programs p
      where p.id = academic_years.program_id
        and p.status = 'active'
    )
  );

create policy academic_years_admin_select
  on public.academic_years
  for select
  to authenticated
  using (public.is_admin());

create policy academic_years_admin_insert
  on public.academic_years
  for insert
  to authenticated
  with check (public.is_admin());

create policy academic_years_admin_update
  on public.academic_years
  for update
  to authenticated
  using (public.is_admin())
  with check (public.is_admin());

-- ===========================================================================
-- PART 8 — semesters
-- ===========================================================================
create policy semesters_select_active_related
  on public.semesters
  for select
  to authenticated
  using (
    status = 'active'
    and (public.is_student() or public.is_instructor())
    and exists (
      select 1
      from public.academic_years ay
      join public.programs p on p.id = ay.program_id
      where ay.id = semesters.academic_year_id
        and ay.status = 'active'
        and p.status = 'active'
    )
  );

create policy semesters_admin_select
  on public.semesters
  for select
  to authenticated
  using (public.is_admin());

create policy semesters_admin_insert
  on public.semesters
  for insert
  to authenticated
  with check (public.is_admin());

create policy semesters_admin_update
  on public.semesters
  for update
  to authenticated
  using (public.is_admin())
  with check (public.is_admin());

-- ===========================================================================
-- PART 9 — courses
-- ===========================================================================
create policy courses_select_active
  on public.courses
  for select
  to authenticated
  using (
    status = 'active'
    and (public.is_student() or public.is_instructor())
  );

create policy courses_admin_select
  on public.courses
  for select
  to authenticated
  using (public.is_admin());

create policy courses_admin_insert
  on public.courses
  for insert
  to authenticated
  with check (public.is_admin());

create policy courses_admin_update
  on public.courses
  for update
  to authenticated
  using (public.is_admin())
  with check (public.is_admin());

-- ===========================================================================
-- PART 10 — course_offerings
-- ===========================================================================
create policy course_offerings_select_enrolled_student
  on public.course_offerings
  for select
  to authenticated
  using (
    public.is_student()
    and public.student_can_view_course_offering(id)
  );

create policy course_offerings_select_assigned_instructor
  on public.course_offerings
  for select
  to authenticated
  using (
    public.is_instructor()
    and instructor_id = auth.uid()
  );

create policy course_offerings_admin_select
  on public.course_offerings
  for select
  to authenticated
  using (public.is_admin());

create policy course_offerings_admin_insert
  on public.course_offerings
  for insert
  to authenticated
  with check (public.is_admin());

create policy course_offerings_admin_update
  on public.course_offerings
  for update
  to authenticated
  using (public.is_admin())
  with check (public.is_admin());
