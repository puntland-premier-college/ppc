-- PPC account lifecycle: archive / restore, real suspension, and permanent delete for mistakes.
--
-- 1. New status 'archived' on profiles, student_profiles, instructor_profiles.
-- 2. has_role(): suspended or archived students/instructors no longer hold their role,
--    so RLS and the portal gates lock them out. Admin role checks are unchanged
--    (no way to lock out the last admin by accident).
-- 3. admin_set_account_archived(): archive or restore a student/instructor account.
-- 4. admin_account_delete_blockers(): records that make a permanent delete unsafe.
-- 5. admin_purge_account_records(): removes registration data for an account with
--    no blockers and returns its document paths. The app then deletes the files
--    and the Auth user (profiles and role rows cascade from auth.users).
--
-- Forward-only. Every function checks is_admin() itself.

-- ---------------------------------------------------------------------------
-- 1. 'archived' status + who/when
-- ---------------------------------------------------------------------------
alter table public.profiles drop constraint if exists profiles_status_check;
alter table public.profiles add constraint profiles_status_check
  check (status in ('active', 'suspended', 'inactive', 'archived'));

alter table public.student_profiles drop constraint if exists student_profiles_status_check;
alter table public.student_profiles add constraint student_profiles_status_check
  check (status in ('active', 'suspended', 'inactive', 'archived'));

alter table public.instructor_profiles drop constraint if exists instructor_profiles_status_check;
alter table public.instructor_profiles add constraint instructor_profiles_status_check
  check (status in ('active', 'suspended', 'inactive', 'archived'));

alter table public.profiles
  add column if not exists archived_at timestamptz,
  add column if not exists archived_by uuid references public.profiles (id) on delete set null;

-- ---------------------------------------------------------------------------
-- 2. Suspended / archived accounts lose their student or instructor role
-- ---------------------------------------------------------------------------
create or replace function public.has_role(target_role text)
returns boolean
language sql
stable
security definer
set search_path to 'public'
as $$
  select exists (
    select 1
    from public.user_roles ur
    where ur.user_id = auth.uid()
      and ur.role = target_role
      and (
        target_role = 'admin'
        or not exists (
          select 1 from public.profiles p
          where p.id = ur.user_id
            and p.status in ('suspended', 'archived')
        )
      )
  );
$$;

-- ---------------------------------------------------------------------------
-- 3. Archive / restore
-- ---------------------------------------------------------------------------
create or replace function public.admin_set_account_archived(p_user_id uuid, p_archived boolean)
returns text
language plpgsql
security definer
set search_path to 'public'
as $$
declare
  v_status text;
  v_role text;
begin
  if not public.is_admin() then
    raise exception 'admin access required' using errcode = '42501';
  end if;
  if p_user_id = auth.uid() then
    raise exception 'you cannot archive your own account';
  end if;

  select role into v_role
  from public.user_roles
  where user_id = p_user_id and role in ('student', 'instructor')
  order by role
  limit 1;
  if v_role is null then
    raise exception 'only student or instructor accounts can be archived';
  end if;
  if exists (select 1 from public.user_roles where user_id = p_user_id and role = 'admin') then
    raise exception 'admin accounts cannot be archived here';
  end if;

  select status into v_status from public.profiles where id = p_user_id;
  if v_status is null then
    raise exception 'account not found';
  end if;

  if p_archived then
    if v_status = 'archived' then
      return 'archived';
    end if;
    update public.profiles
      set status = 'archived', archived_at = now(), archived_by = auth.uid()
      where id = p_user_id;
    update public.student_profiles set status = 'archived' where user_id = p_user_id;
    update public.instructor_profiles set status = 'archived' where user_id = p_user_id;
    return 'archived';
  end if;

  if v_status <> 'archived' then
    return v_status;
  end if;
  update public.profiles
    set status = 'active', archived_at = null, archived_by = null
    where id = p_user_id;
  update public.student_profiles set status = 'active' where user_id = p_user_id;
  update public.instructor_profiles set status = 'active' where user_id = p_user_id;
  return 'active';
end;
$$;

-- ---------------------------------------------------------------------------
-- 4. What blocks a permanent delete
-- ---------------------------------------------------------------------------
create or replace function public.admin_account_delete_blockers(p_user_id uuid)
returns table (item text, total bigint)
language plpgsql
stable
security definer
set search_path to 'public'
as $$
begin
  if not public.is_admin() then
    raise exception 'admin access required' using errcode = '42501';
  end if;

  return query
  select b.item, b.total from (
    -- Student academic and financial history
    select 'payments'::text as item, (select count(*) from public.payments where student_id = p_user_id) as total
    union all select 'invoices', (select count(*) from public.invoices where student_id = p_user_id)
    union all select 'receipts', (select count(*) from public.receipts where student_id = p_user_id)
    union all select 'exam results', (select count(*) from public.exam_results where student_id = p_user_id)
    union all select 'exam attempts', (select count(*) from public.exam_attempts where student_id = p_user_id)
    union all select 'assignment submissions', (select count(*) from public.submissions where student_id = p_user_id)
    union all select 'attendance records', (select count(*) from public.attendance_records where student_id = p_user_id)
    union all select 'lesson progress', (select count(*) from public.lesson_progress where student_id = p_user_id)
    union all select 'certificates', (select count(*) from public.certificates where student_id = p_user_id)
    -- Instructor teaching history
    union all select 'assigned course offerings', (select count(*) from public.course_offerings where instructor_id = p_user_id)
    union all select 'assignments created', (select count(*) from public.assignments where created_by = p_user_id)
    union all select 'graded submissions', (select count(*) from public.submissions where graded_by = p_user_id)
    union all select 'graded exam answers', (select count(*) from public.exam_answers where graded_by = p_user_id)
    union all select 'live classes', (select count(*) from public.live_classes where instructor_id = p_user_id)
    union all select 'assignment attachments', (select count(*) from public.assignment_attachments where uploaded_by = p_user_id)
  ) b
  where b.total > 0;
end;
$$;

-- ---------------------------------------------------------------------------
-- 5. Purge registration data (permanent delete, mistakes only)
-- ---------------------------------------------------------------------------
-- Document delete guards normally protect registered evidence. During a purge
-- the function sets ppc.account_purge to the account id for this transaction only.
create or replace function public.enforce_admission_document_delete_guard()
returns trigger
language plpgsql
as $$
declare
  v_status text;
  v_admission_type text;
  v_student uuid;
  v_required boolean := false;
begin
  select r.status, r.admission_type, r.student_user_id
  into v_status, v_admission_type, v_student
  from public.admission_records r
  where r.id = old.admission_id;

  if v_status is null then
    return old;
  end if;

  if v_student is not null
     and current_setting('ppc.account_purge', true) = v_student::text then
    return old;
  end if;

  if v_status = 'registered' then
    if old.document_type in ('photo', 'certificate', 'transcript') then
      v_required := true;
    elsif old.document_type = 'transfer_documents'
      and v_admission_type = 'transfer' then
      v_required := true;
    end if;

    if v_required then
      raise exception
        'required admission documents cannot be deleted after registration';
    end if;
  end if;

  return old;
end;
$$;

create or replace function public.enforce_instructor_document_delete_guard()
returns trigger
language plpgsql
as $$
declare
  v_status text;
  v_instructor uuid;
begin
  select r.status, r.instructor_user_id into v_status, v_instructor
  from public.instructor_admission_records r
  where r.id = old.admission_id;

  if v_instructor is not null
     and current_setting('ppc.account_purge', true) = v_instructor::text then
    return old;
  end if;

  if v_status = 'registered'
     and old.document_type in ('photo', 'national_id', 'cv', 'degree_certificate') then
    raise exception 'required instructor documents cannot be deleted after registration';
  end if;
  return old;
end;
$$;

create or replace function public.admin_purge_account_records(p_user_id uuid, p_confirm_number text)
returns text[]
language plpgsql
security definer
set search_path to 'public'
as $$
declare
  v_number text;
  v_blockers text;
  v_paths text[] := '{}';
begin
  if not public.is_admin() then
    raise exception 'admin access required' using errcode = '42501';
  end if;
  if p_user_id = auth.uid() then
    raise exception 'you cannot delete your own account';
  end if;
  if exists (select 1 from public.user_roles where user_id = p_user_id and role = 'admin') then
    raise exception 'admin accounts cannot be deleted here';
  end if;

  select coalesce(
    (select student_number from public.student_profiles where user_id = p_user_id),
    (select instructor_number from public.instructor_profiles where user_id = p_user_id)
  ) into v_number;
  if v_number is null then
    raise exception 'student or instructor account not found';
  end if;
  if upper(trim(coalesce(p_confirm_number, ''))) <> upper(v_number) then
    raise exception 'confirmation does not match the account ID';
  end if;

  select string_agg(item || ' (' || total || ')', ', ')
  into v_blockers
  from public.admin_account_delete_blockers(p_user_id);
  if v_blockers is not null then
    raise exception 'account has records that must be kept: %. Archive it instead.', v_blockers;
  end if;

  perform set_config('ppc.account_purge', p_user_id::text, true);

  -- Student registration data
  select v_paths || coalesce(array_agg('admission-documents:' || d.storage_path), '{}')
  into v_paths
  from public.admission_documents d
  join public.admission_records r on r.id = d.admission_id
  where r.student_user_id = p_user_id;

  delete from public.admission_documents d
  using public.admission_records r
  where r.id = d.admission_id and r.student_user_id = p_user_id;
  delete from public.admission_records where student_user_id = p_user_id;
  delete from public.course_enrollments ce
  using public.enrollments e
  where e.id = ce.enrollment_id and e.student_id = p_user_id;
  delete from public.enrollments where student_id = p_user_id;

  -- Instructor registration data
  select v_paths || coalesce(array_agg('instructor-documents:' || d.storage_path), '{}')
  into v_paths
  from public.instructor_admission_documents d
  join public.instructor_admission_records r on r.id = d.admission_id
  where r.instructor_user_id = p_user_id;

  delete from public.instructor_admission_documents d
  using public.instructor_admission_records r
  where r.id = d.admission_id and r.instructor_user_id = p_user_id;
  delete from public.instructor_admission_records where instructor_user_id = p_user_id;

  return v_paths;
end;
$$;

-- ---------------------------------------------------------------------------
-- Grants: callable by signed-in users, each function checks is_admin() itself.
-- ---------------------------------------------------------------------------
revoke all on function public.admin_set_account_archived(uuid, boolean) from public, anon;
revoke all on function public.admin_account_delete_blockers(uuid) from public, anon;
revoke all on function public.admin_purge_account_records(uuid, text) from public, anon;
grant execute on function public.admin_set_account_archived(uuid, boolean) to authenticated;
grant execute on function public.admin_account_delete_blockers(uuid) to authenticated;
grant execute on function public.admin_purge_account_records(uuid, text) to authenticated;
revoke all on function public.enforce_admission_document_delete_guard() from public, anon, authenticated;
revoke all on function public.enforce_instructor_document_delete_guard() from public, anon, authenticated;
