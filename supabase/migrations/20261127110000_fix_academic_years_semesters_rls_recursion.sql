-- Fix infinite RLS recursion between academic_years and semesters SELECT policies.
-- Forward-only. Requires explicit approval before Cloud apply.
--
-- Root cause (42P17):
--   academic_years_select_active_related joins course_offerings → semesters
--   under invoker RLS.
--   semesters_select_active_related EXISTS-reads academic_years under invoker RLS.
--   Evaluating either policy re-enters the other → infinite recursion.
--   Admins hit this too because PostgreSQL ORs all permissive SELECT policies,
--   so academic_years_admin_select alone cannot short-circuit the related policy.
--
-- Fix (same pattern as instructor_teaches_enrollment):
--   SECURITY DEFINER helpers for cross-table checks; recreate both policies.
--   Does not weaken admin authz or broaden student/instructor visibility rules.
--
-- Out of scope: anon lockdown, DELETE grants, data changes.

create or replace function public.is_active_academic_year(p_academic_year_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.academic_years ay
    where ay.id = p_academic_year_id
      and ay.status = 'active'
  );
$$;

comment on function public.is_active_academic_year(uuid) is
  'True when the academic year exists and is active. SECURITY DEFINER avoids academic_years↔semesters RLS recursion.';

revoke all on function public.is_active_academic_year(uuid) from public;
revoke all on function public.is_active_academic_year(uuid) from anon;
grant execute on function public.is_active_academic_year(uuid) to authenticated, service_role;

create or replace function public.instructor_assigned_to_academic_year(p_academic_year_id uuid)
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
    where co.instructor_id = auth.uid()
      and s.academic_year_id = p_academic_year_id
  );
$$;

comment on function public.instructor_assigned_to_academic_year(uuid) is
  'True when auth.uid() instructs an offering under the academic year. SECURITY DEFINER avoids academic_years↔semesters RLS recursion.';

revoke all on function public.instructor_assigned_to_academic_year(uuid) from public;
revoke all on function public.instructor_assigned_to_academic_year(uuid) from anon;
grant execute on function public.instructor_assigned_to_academic_year(uuid) to authenticated, service_role;

drop policy if exists academic_years_select_active_related
  on public.academic_years;

create policy academic_years_select_active_related
  on public.academic_years
  for select
  to authenticated
  using (
    status = 'active'
    and (
      (
        public.is_student()
        and exists (
          select 1
          from public.enrollments e
          where e.student_id = auth.uid()
            and e.status in ('pending', 'active', 'completed')
            and (
              e.academic_year_id is null
              or e.academic_year_id = academic_years.id
            )
        )
      )
      or (
        public.is_instructor()
        and public.instructor_assigned_to_academic_year(academic_years.id)
      )
    )
  );

drop policy if exists semesters_select_active_related
  on public.semesters;

create policy semesters_select_active_related
  on public.semesters
  for select
  to authenticated
  using (
    status = 'active'
    and public.is_active_academic_year(semesters.academic_year_id)
    and (
      (
        public.is_student()
        and exists (
          select 1
          from public.enrollments e
          where e.student_id = auth.uid()
            and e.status in ('pending', 'active', 'completed')
            and (
              (e.semester_id is not null and e.semester_id = semesters.id)
              or (
                e.semester_id is null
                and e.academic_year_id is not null
                and e.academic_year_id = semesters.academic_year_id
              )
            )
        )
      )
      or (
        public.is_instructor()
        and exists (
          select 1
          from public.course_offerings co
          where co.semester_id = semesters.id
            and co.instructor_id = auth.uid()
        )
      )
    )
  );
