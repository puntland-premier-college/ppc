-- PPC Admissions V1 — RPCs + enrollment activation role bridge (forward-only).
-- DO NOT apply without approval.
--
-- Acceptance creates/links a PENDING enrollment only; never grants student role.
-- Student role is granted when an enrollment becomes active (Admin Enrollment).

-- ---------------------------------------------------------------------------
-- Allocate APP-YYYY-nnn (internal helper; not for authenticated clients)
-- ---------------------------------------------------------------------------
create or replace function public.allocate_next_application_reference()
returns text
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_year integer;
  v_next integer;
begin
  v_year := extract(year from (timezone('Africa/Mogadishu', now())))::integer;

  insert into public.admission_application_counters as c (year, last_value)
  values (v_year, 1)
  on conflict (year) do update
  set
    last_value = c.last_value + 1,
    updated_at = now()
  returning c.last_value into v_next;

  return
    'APP-'
    || v_year::text
    || '-'
    || lpad(v_next::text, greatest(3, length(v_next::text)), '0');
end;
$$;

revoke all on function public.allocate_next_application_reference() from public;
revoke all on function public.allocate_next_application_reference() from anon, authenticated;
grant execute on function public.allocate_next_application_reference() to service_role;

comment on function public.allocate_next_application_reference() is
  'Internal allocator for APP-YYYY-nnn. Callable by DEFINER owners / service_role only.';

-- ---------------------------------------------------------------------------
-- Grant student role when enrollment becomes active (Admin Enrollment path)
-- ---------------------------------------------------------------------------
create or replace function public.grant_student_role_on_enrollment_activation()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  if new.status = 'active'
     and (tg_op = 'INSERT' or old.status is distinct from 'active') then
    insert into public.user_roles (user_id, role)
    values (new.student_id, 'student')
    on conflict do nothing;
  end if;
  return new;
end;
$$;

revoke all on function public.grant_student_role_on_enrollment_activation() from public;
revoke all on function public.grant_student_role_on_enrollment_activation() from anon, authenticated;

drop trigger if exists enrollments_grant_student_role_on_active on public.enrollments;
create trigger enrollments_grant_student_role_on_active
  after insert or update of status
  on public.enrollments
  for each row
  execute function public.grant_student_role_on_enrollment_activation();

comment on function public.grant_student_role_on_enrollment_activation() is
  'On enrollment activation (status=active), ensure user_roles.student exists. Idempotent.';

-- ---------------------------------------------------------------------------
-- Freeze program/year/semester after first submission (applicant cannot change)
-- ---------------------------------------------------------------------------
create or replace function public.enforce_admission_academic_immutable()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  if tg_op <> 'UPDATE' then
    return new;
  end if;

  if old.submitted_at is not null
     and (
       new.program_id is distinct from old.program_id
       or new.academic_year_id is distinct from old.academic_year_id
       or new.semester_id is distinct from old.semester_id
     )
     and not public.is_admin() then
    raise exception
      'program and academic period cannot be changed after submission';
  end if;

  return new;
end;
$$;

revoke all on function public.enforce_admission_academic_immutable() from public;
revoke all on function public.enforce_admission_academic_immutable() from anon, authenticated;

drop trigger if exists admission_applications_academic_immutable
  on public.admission_applications;
create trigger admission_applications_academic_immutable
  before update of program_id, academic_year_id, semester_id
  on public.admission_applications
  for each row
  execute function public.enforce_admission_academic_immutable();

-- ---------------------------------------------------------------------------
-- Document count quota per application
-- ---------------------------------------------------------------------------
create or replace function public.enforce_admission_document_quota()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_app_id uuid;
  v_count integer;
  v_max constant integer := 20;
begin
  -- Serialize concurrent metadata inserts for the same application.
  -- Lock the parent application row in the same transaction as COUNT + INSERT
  -- (BEFORE INSERT trigger shares the caller's insert transaction).
  -- Concurrent sessions block on FOR UPDATE until the first insert commits/rolls back.
  select a.id
  into v_app_id
  from public.admission_applications a
  where a.id = new.application_id
  for update;

  if not found then
    raise exception 'application not found for document upload';
  end if;

  select count(*)::integer into v_count
  from public.admission_application_documents d
  where d.application_id = new.application_id;

  if v_count >= v_max then
    raise exception 'document limit of % reached for this application', v_max;
  end if;

  return new;
end;
$$;

revoke all on function public.enforce_admission_document_quota() from public;
revoke all on function public.enforce_admission_document_quota() from anon, authenticated;

drop trigger if exists admission_documents_quota on public.admission_application_documents;
create trigger admission_documents_quota
  before insert on public.admission_application_documents
  for each row
  execute function public.enforce_admission_document_quota();

-- ---------------------------------------------------------------------------
-- Ensure authenticated user has a profiles row (no role granted)
-- Trusted email comes from auth.users; client-supplied email must match if set.
-- ---------------------------------------------------------------------------
create or replace function public.ensure_own_profile(
  p_full_name text,
  p_email text,
  p_phone text default null,
  p_country text default 'Somalia'
)
returns public.profiles
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_uid uuid := auth.uid();
  v_row public.profiles;
  v_name text := nullif(trim(coalesce(p_full_name, '')), '');
  v_auth_email text;
  v_email text;
  v_supplied text := lower(nullif(trim(coalesce(p_email, '')), ''));
begin
  if v_uid is null then
    raise exception 'not authenticated';
  end if;
  if v_name is null then
    raise exception 'full_name is required';
  end if;

  select lower(nullif(trim(u.email), ''))
  into v_auth_email
  from auth.users u
  where u.id = v_uid;

  if v_auth_email is null then
    raise exception 'authenticated email is required';
  end if;

  if v_supplied is not null and v_supplied is distinct from v_auth_email then
    raise exception 'email does not match authenticated account';
  end if;

  v_email := v_auth_email;

  select * into v_row from public.profiles where id = v_uid;
  if found then
    return v_row;
  end if;

  insert into public.profiles (
    id, full_name, email, phone, country, status
  ) values (
    v_uid,
    v_name,
    v_email,
    nullif(trim(coalesce(p_phone, '')), ''),
    coalesce(nullif(trim(coalesce(p_country, '')), ''), 'Somalia'),
    'active'
  )
  returning * into v_row;

  return v_row;
end;
$$;

revoke all on function public.ensure_own_profile(text, text, text, text) from public;
revoke all on function public.ensure_own_profile(text, text, text, text) from anon;
grant execute on function public.ensure_own_profile(text, text, text, text)
  to authenticated, service_role;

-- ---------------------------------------------------------------------------
-- Start draft application for signed-in user
-- ---------------------------------------------------------------------------
create or replace function public.start_admission_application(p_program_id uuid)
returns public.admission_applications
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_uid uuid := auth.uid();
  v_program public.programs%rowtype;
  v_row public.admission_applications;
  v_ref text;
  v_email text;
  v_full_name text;
  v_country text;
  v_first text;
  v_rest text;
  v_last text;
begin
  if v_uid is null then
    raise exception 'not authenticated';
  end if;

  if not exists (select 1 from public.profiles p where p.id = v_uid) then
    raise exception 'profile required before starting an application';
  end if;

  -- Reduce duplicate draft races; unique indexes remain the final safeguard.
  perform pg_advisory_xact_lock(
    hashtext('admission_start:' || v_uid::text),
    hashtext(p_program_id::text)
  );

  select * into v_program
  from public.programs
  where id = p_program_id
  for share;

  if not found then
    raise exception 'program not found';
  end if;
  if v_program.status is distinct from 'active' then
    raise exception 'program is not open for applications';
  end if;

  select * into v_row
  from public.admission_applications a
  where a.user_id = v_uid
    and a.program_id = p_program_id
    and a.status in ('draft', 'info_required', 'submitted', 'under_review')
  order by
    case a.status
      when 'draft' then 0
      when 'info_required' then 1
      when 'submitted' then 2
      when 'under_review' then 3
      else 4
    end,
    a.updated_at desc
  limit 1;

  if found then
    return v_row;
  end if;

  select
    coalesce(p.email, ''),
    coalesce(nullif(trim(p.full_name), ''), 'Applicant'),
    coalesce(p.country, 'Somalia')
  into v_email, v_full_name, v_country
  from public.profiles p
  where p.id = v_uid;

  v_first := split_part(v_full_name, ' ', 1);
  v_rest := trim(substr(v_full_name, length(v_first) + 1));
  v_last := coalesce(nullif(v_rest, ''), v_first);

  v_ref := public.allocate_next_application_reference();

  insert into public.admission_applications (
    reference_number,
    user_id,
    status,
    program_id,
    email,
    first_name,
    last_name,
    country
  ) values (
    v_ref,
    v_uid,
    'draft',
    p_program_id,
    v_email,
    v_first,
    v_last,
    v_country
  )
  returning * into v_row;

  return v_row;
end;
$$;

revoke all on function public.start_admission_application(uuid) from public;
revoke all on function public.start_admission_application(uuid) from anon;
grant execute on function public.start_admission_application(uuid)
  to authenticated, service_role;

-- ---------------------------------------------------------------------------
-- Submit application (draft / info_required → submitted)
-- ---------------------------------------------------------------------------
create or replace function public.submit_admission_application(p_application_id uuid)
returns public.admission_applications
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_uid uuid := auth.uid();
  v_row public.admission_applications;
begin
  if v_uid is null then
    raise exception 'not authenticated';
  end if;

  select * into v_row
  from public.admission_applications a
  where a.id = p_application_id
  for update;

  if not found then
    raise exception 'application not found';
  end if;
  if v_row.user_id is distinct from v_uid then
    raise exception 'forbidden';
  end if;
  if v_row.status not in ('draft', 'info_required') then
    raise exception 'application cannot be submitted from status %', v_row.status;
  end if;

  if nullif(trim(v_row.first_name), '') is null
     or nullif(trim(v_row.last_name), '') is null
     or nullif(trim(v_row.email), '') is null
     or v_row.date_of_birth is null
     or nullif(trim(coalesce(v_row.phone, '')), '') is null
     or nullif(trim(coalesce(v_row.previous_school, '')), '') is null
     or nullif(trim(coalesce(v_row.highest_qualification, '')), '') is null
     or v_row.program_id is null
  then
    raise exception 'application is incomplete';
  end if;

  if not exists (
    select 1
    from public.admission_application_documents d
    where d.application_id = v_row.id
  ) then
    raise exception 'at least one supporting document is required';
  end if;

  update public.admission_applications
  set
    status = 'submitted',
    submitted_at = coalesce(submitted_at, now())
  where id = v_row.id
  returning * into v_row;

  return v_row;
end;
$$;

revoke all on function public.submit_admission_application(uuid) from public;
revoke all on function public.submit_admission_application(uuid) from anon;
grant execute on function public.submit_admission_application(uuid)
  to authenticated, service_role;

-- ---------------------------------------------------------------------------
-- Admin correct program / academic period after submission (audited)
-- ---------------------------------------------------------------------------
create or replace function public.admin_correct_admission_placement(
  p_application_id uuid,
  p_program_id uuid,
  p_academic_year_id uuid default null,
  p_semester_id uuid default null,
  p_reason text default null
)
returns public.admission_applications
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_uid uuid := auth.uid();
  v_row public.admission_applications;
  v_program_type text;
  v_reason text := nullif(trim(coalesce(p_reason, '')), '');
  v_prev_program uuid;
  v_prev_year uuid;
  v_prev_semester uuid;
begin
  if v_uid is null then
    raise exception 'not authenticated';
  end if;
  if not public.is_admin() then
    raise exception 'only admins can correct application placement';
  end if;
  if v_reason is null then
    raise exception 'correction reason is required';
  end if;

  select * into v_row
  from public.admission_applications a
  where a.id = p_application_id
  for update;

  if not found then
    raise exception 'application not found';
  end if;
  if v_row.status in ('accepted', 'rejected') then
    raise exception 'cannot correct placement on a decided application';
  end if;

  select pr.program_type into v_program_type
  from public.programs pr
  where pr.id = p_program_id and pr.status = 'active';

  if not found then
    raise exception 'program not found or not active';
  end if;

  if v_program_type = 'short_course' then
    if p_academic_year_id is not null or p_semester_id is not null then
      raise exception 'short course applications must not include academic year or semester';
    end if;
  elsif p_academic_year_id is null then
    raise exception 'academic year is required for this program type';
  end if;

  v_prev_program := v_row.program_id;
  v_prev_year := v_row.academic_year_id;
  v_prev_semester := v_row.semester_id;

  update public.admission_applications
  set
    program_id = p_program_id,
    academic_year_id = p_academic_year_id,
    semester_id = p_semester_id
  where id = v_row.id
  returning * into v_row;

  -- Same transaction as the placement UPDATE: failure rolls back both.
  insert into public.admission_placement_corrections (
    application_id,
    corrected_by,
    previous_program_id,
    previous_academic_year_id,
    previous_semester_id,
    new_program_id,
    new_academic_year_id,
    new_semester_id,
    reason
  ) values (
    v_row.id,
    v_uid,
    v_prev_program,
    v_prev_year,
    v_prev_semester,
    p_program_id,
    p_academic_year_id,
    p_semester_id,
    v_reason
  );

  return v_row;
end;
$$;

revoke all on function public.admin_correct_admission_placement(uuid, uuid, uuid, uuid, text)
  from public;
revoke all on function public.admin_correct_admission_placement(uuid, uuid, uuid, uuid, text)
  from anon;
grant execute on function public.admin_correct_admission_placement(uuid, uuid, uuid, uuid, text)
  to authenticated, service_role;

comment on function public.admin_correct_admission_placement(uuid, uuid, uuid, uuid, text) is
  'Admin-only placement correction with immutable audit row in the same transaction.';

-- ---------------------------------------------------------------------------
-- Admin decide: accept (pending enrollment) / reject / request info / under review
-- ---------------------------------------------------------------------------
create or replace function public.decide_admission_application(
  p_application_id uuid,
  p_decision text,
  p_reason text default null
)
returns public.admission_applications
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_uid uuid := auth.uid();
  v_row public.admission_applications;
  v_enrollment_id uuid;
  v_existing_id uuid;
  v_existing_status text;
  v_student_number text;
  v_program_type text;
  v_reason text := nullif(trim(coalesce(p_reason, '')), '');
begin
  if v_uid is null then
    raise exception 'not authenticated';
  end if;
  if not public.is_admin() then
    raise exception 'only admins can decide applications';
  end if;
  if p_decision not in ('under_review', 'info_required', 'accepted', 'rejected') then
    raise exception 'invalid decision';
  end if;

  select * into v_row
  from public.admission_applications a
  where a.id = p_application_id
  for update;

  if not found then
    raise exception 'application not found';
  end if;

  if v_row.status in ('accepted', 'rejected') then
    raise exception 'application already decided';
  end if;

  if p_decision in ('accepted', 'rejected') then
    if v_row.status not in ('submitted', 'under_review') then
      raise exception
        'final decisions require status submitted or under_review (current: %)',
        v_row.status;
    end if;
  elsif p_decision = 'under_review' then
    if v_row.status not in ('submitted', 'under_review', 'info_required') then
      raise exception
        'cannot mark under_review from status %',
        v_row.status;
    end if;
  elsif p_decision = 'info_required' then
    if v_row.status not in ('submitted', 'under_review', 'info_required') then
      raise exception
        'cannot request information from status %',
        v_row.status;
    end if;
  end if;

  if p_decision = 'accepted' then
    select pr.program_type into v_program_type
    from public.programs pr
    where pr.id = v_row.program_id;

    if not found then
      raise exception 'program not found';
    end if;

    if v_program_type is distinct from 'short_course'
       and v_row.academic_year_id is null then
      raise exception
        'academic year is required on the application before acceptance';
    end if;

    if v_program_type = 'short_course'
       and (v_row.academic_year_id is not null or v_row.semester_id is not null) then
      raise exception
        'short course applications must not include academic year or semester';
    end if;

    -- student_profiles required by enrollments.student_id FK; role is NOT granted here
    if not exists (
      select 1 from public.student_profiles sp where sp.user_id = v_row.user_id
    ) then
      v_student_number := public.allocate_next_student_number();
      insert into public.student_profiles (
        user_id, student_number, admission_date, status
      ) values (
        v_row.user_id, v_student_number, current_date, 'active'
      );
    end if;

    -- Update non-email profile fields from application (email stays auth-trusted)
    if coalesce(nullif(trim(v_row.first_name || ' ' || coalesce(v_row.last_name, '')), ''), '') <> '' then
      update public.profiles
      set
        full_name = trim(
          v_row.first_name
          || ' '
          || coalesce(v_row.middle_name || ' ', '')
          || v_row.last_name
        ),
        phone = coalesce(nullif(trim(coalesce(v_row.phone, '')), ''), phone),
        date_of_birth = coalesce(v_row.date_of_birth, date_of_birth),
        country = coalesce(nullif(trim(v_row.country), ''), country)
      where id = v_row.user_id;
    end if;

    -- Existing enrollment for same placement (lock if present)
    select e.id, e.status
    into v_existing_id, v_existing_status
    from public.enrollments e
    where e.id = (
      select e2.id
      from public.enrollments e2
      where e2.student_id = v_row.user_id
        and e2.program_id = v_row.program_id
        and e2.academic_year_id is not distinct from v_row.academic_year_id
        and e2.semester_id is not distinct from v_row.semester_id
      order by
        case e2.status
          when 'pending' then 0
          when 'active' then 1
          when 'suspended' then 2
          when 'completed' then 3
          when 'withdrawn' then 4
          when 'cancelled' then 5
          else 6
        end,
        e2.created_at desc
      limit 1
    )
    for update;

    if found then
      if v_existing_status = 'pending' then
        v_enrollment_id := v_existing_id;
      elsif v_existing_status = 'active' then
        raise exception
          'student already has an active enrollment for this program and academic period; resolve it in Admin Enrollment before accepting';
      elsif v_existing_status in ('suspended', 'completed') then
        raise exception
          'student has an existing % enrollment for this program and academic period; resolve it in Admin Enrollment before accepting',
          v_existing_status;
      elsif v_existing_status in ('withdrawn', 'cancelled') then
        -- Historical terminal statuses are outside uniqueness; create a new pending.
        insert into public.enrollments (
          student_id,
          program_id,
          academic_year_id,
          semester_id,
          status,
          enrollment_date
        ) values (
          v_row.user_id,
          v_row.program_id,
          v_row.academic_year_id,
          v_row.semester_id,
          'pending',
          current_date
        )
        returning id into v_enrollment_id;
      else
        raise exception
          'unsupported existing enrollment status % for this placement',
          v_existing_status;
      end if;
    else
      insert into public.enrollments (
        student_id,
        program_id,
        academic_year_id,
        semester_id,
        status,
        enrollment_date
      ) values (
        v_row.user_id,
        v_row.program_id,
        v_row.academic_year_id,
        v_row.semester_id,
        'pending',
        current_date
      )
      returning id into v_enrollment_id;
    end if;

    update public.admission_applications
    set
      status = 'accepted',
      enrollment_id = v_enrollment_id,
      decided_at = now(),
      decided_by = v_uid,
      decision_reason = v_reason
    where id = v_row.id
    returning * into v_row;

    insert into public.admission_application_messages (
      application_id, body, is_from_admin, created_by
    ) values (
      v_row.id,
      'Your application has been accepted. A pending enrollment was created and will be completed by PPC admissions/enrollment staff.',
      true,
      v_uid
    );

    insert into public.notifications (
      user_id, title, message, type, reference_type, reference_id
    ) values (
      v_row.user_id,
      'Application accepted',
      'Your admissions application ' || v_row.reference_number
        || ' was accepted. Your enrollment is pending final activation.',
      'system',
      'admission_application',
      v_row.id
    );

    return v_row;
  end if;

  update public.admission_applications
  set
    status = p_decision,
    decided_at = case when p_decision = 'rejected' then now() else decided_at end,
    decided_by = case when p_decision = 'rejected' then v_uid else decided_by end,
    decision_reason = v_reason
  where id = v_row.id
  returning * into v_row;

  if p_decision = 'info_required' then
    insert into public.admission_application_messages (
      application_id, body, is_from_admin, created_by
    ) values (
      v_row.id,
      coalesce(
        v_reason,
        'Admissions needs more information to continue reviewing your application.'
      ),
      true,
      v_uid
    );
  elsif p_decision = 'rejected' then
    insert into public.admission_application_messages (
      application_id, body, is_from_admin, created_by
    ) values (
      v_row.id,
      coalesce(
        v_reason,
        'Your application was not accepted at this time.'
      ),
      true,
      v_uid
    );
  end if;

  insert into public.notifications (
    user_id, title, message, type, reference_type, reference_id
  ) values (
    v_row.user_id,
    'Application update',
    'Your admissions application ' || v_row.reference_number || ' is now ' || p_decision || '.',
    'system',
    'admission_application',
    v_row.id
  );

  return v_row;
end;
$$;

revoke all on function public.decide_admission_application(uuid, text, text) from public;
revoke all on function public.decide_admission_application(uuid, text, text) from anon;
grant execute on function public.decide_admission_application(uuid, text, text)
  to authenticated, service_role;

comment on function public.decide_admission_application(uuid, text, text) is
  'Admin-only admissions decisions. Acceptance creates/links pending enrollment; student role is deferred until enrollment activation.';
