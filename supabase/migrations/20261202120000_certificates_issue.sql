-- PPC Certificates: admin issue / revoke flow and public verification.
--
-- Rules (enforced here, not only in the app):
--   * only admins issue or revoke (SECURITY DEFINER RPCs, is_admin() checked first);
--   * the enrollment must be completed (existing trigger enforce_certificate_enrollment_completed);
--   * one issued certificate per enrollment (existing partial unique index);
--   * a student with an outstanding balance needs an explicit override reason;
--   * archived students cannot receive a certificate;
--   * revoking needs a reason; a revoked certificate stays on record and fails verification.
-- Name and program are snapshotted at issue time so later edits do not alter a printed certificate.
-- Verification is public (anon) through verify_certificate(), which returns only display fields.

alter table public.certificates
  add column if not exists student_name text,
  add column if not exists program_code text,
  add column if not exists program_name text,
  add column if not exists program_type text,
  add column if not exists completion_date date,
  add column if not exists issued_by uuid references public.profiles (id) on delete set null,
  add column if not exists override_reason text,
  add column if not exists revoked_by uuid references public.profiles (id) on delete set null;

create table if not exists public.certificate_number_counters (
  year integer primary key,
  last_value integer not null default 0
);
alter table public.certificate_number_counters enable row level security;
revoke all on public.certificate_number_counters from anon, authenticated;

-- ---------------------------------------------------------------------------
-- Issue
-- ---------------------------------------------------------------------------
create or replace function public.admin_issue_certificate(
  p_enrollment_id uuid,
  p_issued_date date default null,
  p_override_reason text default null
)
returns jsonb
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  v_enrollment record;
  v_balance numeric;
  v_override text := nullif(btrim(coalesce(p_override_reason, '')), '');
  v_issued date := coalesce(p_issued_date, (now() at time zone 'Africa/Mogadishu')::date);
  v_year integer;
  v_seq integer;
  v_number text;
  v_code text;
  v_id uuid;
begin
  if not public.is_admin() then
    raise exception 'Admin access required.' using errcode = '42501';
  end if;

  select e.id, e.student_id, e.status, e.completed_at, e.program_id, e.enrollment_date,
         p.code as program_code, p.name as program_name, p.program_type,
         pr.full_name, sp.status as student_status
    into v_enrollment
    from public.enrollments e
    join public.programs p on p.id = e.program_id
    join public.student_profiles sp on sp.user_id = e.student_id
    join public.profiles pr on pr.id = e.student_id
   where e.id = p_enrollment_id;

  if not found then
    raise exception 'Enrollment not found.';
  end if;
  if v_enrollment.status is distinct from 'completed' then
    raise exception 'The enrollment must be marked Completed before a certificate can be issued.';
  end if;
  if v_enrollment.student_status = 'archived' then
    raise exception 'This student is archived. Restore the account before issuing a certificate.';
  end if;
  if exists (
    select 1 from public.certificates c
     where c.enrollment_id = p_enrollment_id and c.status = 'issued'
  ) then
    raise exception 'A certificate has already been issued for this enrollment.';
  end if;
  -- Moving to the next semester also marks an enrollment completed; that is not
  -- program completion. Only the latest enrollment of a finished program qualifies.
  if exists (
    select 1 from public.enrollments o
     where o.student_id = v_enrollment.student_id
       and o.program_id = v_enrollment.program_id
       and o.id <> p_enrollment_id
       and (o.status in ('pending', 'active', 'suspended')
            or (o.status = 'completed' and o.enrollment_date > v_enrollment.enrollment_date))
  ) then
    raise exception 'The student is still studying this program (a later or open enrollment exists). Issue the certificate on the final completed enrollment.';
  end if;
  if exists (
    select 1 from public.certificates c
      join public.enrollments ce on ce.id = c.enrollment_id
     where c.student_id = v_enrollment.student_id
       and ce.program_id = v_enrollment.program_id
       and c.status = 'issued'
  ) then
    raise exception 'A certificate for this program has already been issued to this student.';
  end if;
  if v_issued > (now() at time zone 'Africa/Mogadishu')::date then
    raise exception 'Issue date cannot be in the future.';
  end if;

  select coalesce(sum(i.balance), 0)
    into v_balance
    from public.invoices i
   where i.student_id = v_enrollment.student_id
     and i.status not in ('cancelled', 'draft')
     and i.balance > 0;

  if v_balance > 0 and (v_override is null or length(v_override) < 5) then
    raise exception 'Student has an outstanding balance of USD %. Give an override reason (at least 5 characters) to issue anyway.',
      to_char(v_balance, 'FM999999990.00');
  end if;
  if v_balance <= 0 then
    v_override := null;
  end if;
  if v_override is not null and length(v_override) > 500 then
    raise exception 'Override reason must be 500 characters or fewer.';
  end if;

  v_year := extract(year from v_issued)::integer;
  insert into public.certificate_number_counters as c (year, last_value)
  values (v_year, 1)
  on conflict (year) do update set last_value = c.last_value + 1
  returning last_value into v_seq;
  v_number := format('PPC-CERT-%s-%s', v_year, lpad(v_seq::text, 6, '0'));

  loop
    v_code := upper(substr(encode(gen_random_bytes(8), 'hex'), 1, 12));
    v_code := substr(v_code, 1, 4) || '-' || substr(v_code, 5, 4) || '-' || substr(v_code, 9, 4);
    exit when not exists (select 1 from public.certificates where verification_code = v_code);
  end loop;

  insert into public.certificates (
    certificate_number, student_id, enrollment_id, issued_date, status, verification_code,
    student_name, program_code, program_name, program_type, completion_date,
    issued_by, override_reason
  ) values (
    v_number, v_enrollment.student_id, p_enrollment_id, v_issued, 'issued', v_code,
    v_enrollment.full_name, v_enrollment.program_code, v_enrollment.program_name,
    v_enrollment.program_type,
    case when v_enrollment.completed_at is null then null
         else (v_enrollment.completed_at at time zone 'Africa/Mogadishu')::date end,
    auth.uid(), v_override
  )
  returning id into v_id;

  return jsonb_build_object(
    'id', v_id,
    'certificateNumber', v_number,
    'verificationCode', v_code,
    'overridden', v_override is not null
  );
end;
$$;

-- ---------------------------------------------------------------------------
-- Revoke
-- ---------------------------------------------------------------------------
create or replace function public.admin_revoke_certificate(p_certificate_id uuid, p_reason text)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_reason text := btrim(coalesce(p_reason, ''));
  v_number text;
begin
  if not public.is_admin() then
    raise exception 'Admin access required.' using errcode = '42501';
  end if;
  if length(v_reason) < 5 then
    raise exception 'Give a reason for revoking (at least 5 characters).';
  end if;
  if length(v_reason) > 500 then
    raise exception 'Reason must be 500 characters or fewer.';
  end if;

  update public.certificates
     set status = 'revoked',
         revoked_at = now(),
         revoked_by = auth.uid(),
         revocation_reason = v_reason
   where id = p_certificate_id and status = 'issued'
  returning certificate_number into v_number;

  if v_number is null then
    raise exception 'Certificate not found or already revoked.';
  end if;
  return jsonb_build_object('certificateNumber', v_number);
end;
$$;

-- The revoke UPDATE changes status only; skip the completed-enrollment check for it,
-- so a certificate can be revoked even if the enrollment status changed later.
create or replace function public.enforce_certificate_enrollment_completed()
returns trigger
language plpgsql
as $function$
declare
  v_enrollment_status text;
begin
  if tg_op = 'UPDATE' and new.status = 'revoked' and new.enrollment_id = old.enrollment_id then
    return new;
  end if;

  select e.status
  into v_enrollment_status
  from public.enrollments e
  where e.id = new.enrollment_id;

  if not found then
    raise exception 'enrollment % not found', new.enrollment_id;
  end if;

  if v_enrollment_status is distinct from 'completed' then
    raise exception
      'certificate for enrollment % requires enrollment status completed (found %)',
      new.enrollment_id, v_enrollment_status;
  end if;

  return new;
end;
$function$;

-- ---------------------------------------------------------------------------
-- Public verification (anon). Returns display fields only, never ids or contacts.
-- ---------------------------------------------------------------------------
create or replace function public.verify_certificate(p_code text)
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v_norm text := upper(regexp_replace(coalesce(p_code, ''), '[^A-Za-z0-9]', '', 'g'));
  v_row record;
begin
  if length(v_norm) <> 12 then
    return null;
  end if;
  select c.certificate_number, c.student_name, c.program_code, c.program_name, c.program_type,
         c.issued_date, c.completion_date, c.status, c.revoked_at
    into v_row
    from public.certificates c
   where replace(c.verification_code, '-', '') = v_norm
   limit 1;
  if not found then
    return null;
  end if;
  return jsonb_build_object(
    'certificateNumber', v_row.certificate_number,
    'studentName', v_row.student_name,
    'programCode', v_row.program_code,
    'programName', v_row.program_name,
    'programType', v_row.program_type,
    'issuedDate', v_row.issued_date,
    'completionDate', v_row.completion_date,
    'status', v_row.status,
    'revokedAt', v_row.revoked_at
  );
end;
$$;

revoke all on function public.admin_issue_certificate(uuid, date, text) from public, anon;
revoke all on function public.admin_revoke_certificate(uuid, text) from public, anon;
revoke all on function public.verify_certificate(text) from public;
grant execute on function public.admin_issue_certificate(uuid, date, text) to authenticated;
grant execute on function public.admin_revoke_certificate(uuid, text) to authenticated;
grant execute on function public.verify_certificate(text) to anon, authenticated;
