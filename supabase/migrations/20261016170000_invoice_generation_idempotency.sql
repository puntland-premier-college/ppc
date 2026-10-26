-- Invoice bulk generation: duplicate protection + atomic admin RPC.
-- Forward-only. Not applied by the generation UI task — requires explicit approval.
--
-- Cloud verification (before this migration):
--   - invoices RLS + admin grants already applied.
--   - Unique only on invoice_number; no (enrollment_id, fee_structure_id) rule.
--   - No billing-period columns on fee_structures / invoices.
--   - balance is GENERATED; amount_paid not grantable for authenticated UPDATE.
--
-- Billing context (schema-safe, no invented period fields):
--   One non-cancelled invoice per (enrollment_id, fee_structure_id) when a fee
--   structure is attached. Manual invoices without fee_structure_id are uncapped.
--   Cancelled invoices do not block a later re-issue.
--
-- Period-specific tuition (year/semester on the fee itself) would need a future
-- schema enhancement — not invented here. Generation filters enrollments by
-- program (+ optional year/semester on the enrollment) only.
--
-- This migration:
--   1) Partial unique index for concurrent-safe idempotency.
--   2) SECURITY INVOKER RPC admin_generate_invoices (is_admin, one transaction).
--
-- Out of scope: anon, DELETE, amount_paid writes, payments/receipts, service_role.

-- ===========================================================================
-- 1) Duplicate protection
-- ===========================================================================
create unique index if not exists invoices_enrollment_fee_open_uidx
  on public.invoices (enrollment_id, fee_structure_id)
  where fee_structure_id is not null
    and status <> 'cancelled';

comment on index public.invoices_enrollment_fee_open_uidx is
  'At most one non-cancelled invoice per enrollment + fee structure; enables safe retry of bulk generation.';

-- ===========================================================================
-- 2) Atomic bulk generation (admin only, SECURITY INVOKER)
-- ===========================================================================
create or replace function public.admin_generate_invoices(
  p_fee_structure_id uuid,
  p_enrollment_ids uuid[] default null,
  p_academic_year_id uuid default null,
  p_semester_id uuid default null,
  p_due_date date default null,
  p_description text default null
)
returns jsonb
language plpgsql
security invoker
set search_path = public
as $$
declare
  v_fee public.fee_structures%rowtype;
  v_year text := to_char((timezone('utc', now())), 'YYYY');
  v_lock_key bigint;
  v_max_seq integer := 0;
  v_seq integer;
  v_desc text;
  v_created jsonb := '[]'::jsonb;
  v_skipped jsonb := '[]'::jsonb;
  v_created_count integer := 0;
  v_skipped_count integer := 0;
  v_total_amount numeric := 0;
  r record;
  v_invoice_id uuid;
  v_invoice_number text;
  v_exists boolean;
  v_candidate_count integer := 0;
begin
  if auth.uid() is null then
    raise exception 'Authentication required'
      using errcode = '42501';
  end if;

  if not public.is_admin() then
    raise exception 'Admin access required'
      using errcode = '42501';
  end if;

  if p_fee_structure_id is null then
    raise exception 'Fee structure is required'
      using errcode = '22023';
  end if;

  select *
    into v_fee
  from public.fee_structures
  where id = p_fee_structure_id
  for update;

  if not found then
    raise exception 'Fee structure not found'
      using errcode = 'P0002';
  end if;

  if v_fee.status is distinct from 'active' then
    raise exception 'Fee structure must be active'
      using errcode = '22023';
  end if;

  if v_fee.amount is null or v_fee.amount <= 0 then
    raise exception 'Fee structure amount must be greater than zero'
      using errcode = '22023';
  end if;

  v_desc := nullif(trim(coalesce(p_description, '')), '');
  if v_desc is null then
    v_desc := v_fee.name;
  end if;
  if length(v_desc) > 500 then
    raise exception 'Description must be 500 characters or fewer'
      using errcode = '22023';
  end if;

  -- Serialize invoice_number allocation for this calendar year.
  v_lock_key := hashtextextended('ppc_invoice_number_' || v_year, 0);
  perform pg_advisory_xact_lock(v_lock_key);

  select coalesce(
    max((regexp_match(i.invoice_number, '^INV-' || v_year || '-([0-9]+)$'))[1]::integer),
    0
  )
    into v_max_seq
  from public.invoices i
  where i.invoice_number ~ ('^INV-' || v_year || '-[0-9]+$');

  v_seq := v_max_seq;

  for r in
    select
      e.id as enrollment_id,
      e.student_id,
      e.status as enrollment_status,
      e.program_id,
      sp.student_number,
      pr.full_name as student_name
    from public.enrollments e
    join public.student_profiles sp on sp.user_id = e.student_id
    join public.profiles pr on pr.id = sp.user_id
    where e.program_id = v_fee.program_id
      and e.status = 'active'
      and e.student_id is not null
      and (
        p_enrollment_ids is null
        or e.id = any (p_enrollment_ids)
      )
      and (
        p_academic_year_id is null
        or e.academic_year_id = p_academic_year_id
      )
      and (
        p_semester_id is null
        or e.semester_id = p_semester_id
      )
    order by sp.student_number
  loop
    v_candidate_count := v_candidate_count + 1;

    if v_candidate_count > 500 then
      raise exception 'Generation is limited to 500 enrollments per run. Narrow the selection and retry.'
        using errcode = '22023';
    end if;

    select exists (
      select 1
      from public.invoices i
      where i.enrollment_id = r.enrollment_id
        and i.fee_structure_id = v_fee.id
        and i.status <> 'cancelled'
    )
      into v_exists;

    if v_exists then
      v_skipped_count := v_skipped_count + 1;
      v_skipped := v_skipped || jsonb_build_array(
        jsonb_build_object(
          'enrollmentId', r.enrollment_id,
          'studentUserId', r.student_id,
          'studentNumber', r.student_number,
          'studentName', r.student_name,
          'reason', 'Open invoice already exists for this enrollment and fee structure'
        )
      );
      continue;
    end if;

    v_seq := v_seq + 1;
    v_invoice_number := 'INV-' || v_year || '-' || lpad(v_seq::text, 3, '0');

    begin
      insert into public.invoices (
        invoice_number,
        student_id,
        enrollment_id,
        fee_structure_id,
        description,
        amount,
        currency,
        due_date,
        status
      )
      values (
        v_invoice_number,
        r.student_id,
        r.enrollment_id,
        v_fee.id,
        v_desc,
        v_fee.amount,
        v_fee.currency,
        p_due_date,
        'unpaid'
      )
      returning id into v_invoice_id;

      v_created_count := v_created_count + 1;
      v_total_amount := v_total_amount + v_fee.amount;
      v_created := v_created || jsonb_build_array(
        jsonb_build_object(
          'id', v_invoice_id,
          'invoiceNumber', v_invoice_number,
          'enrollmentId', r.enrollment_id,
          'studentUserId', r.student_id,
          'studentNumber', r.student_number,
          'studentName', r.student_name,
          'amount', v_fee.amount
        )
      );
    exception
      when unique_violation then
        -- Concurrent generator or race: treat as skip (idempotent retry).
        v_skipped_count := v_skipped_count + 1;
        v_skipped := v_skipped || jsonb_build_array(
          jsonb_build_object(
            'enrollmentId', r.enrollment_id,
            'studentUserId', r.student_id,
            'studentNumber', r.student_number,
            'studentName', r.student_name,
            'reason', 'Skipped due to concurrent duplicate protection'
          )
        );
    end;
  end loop;

  return jsonb_build_object(
    'feeStructureId', v_fee.id,
    'feeName', v_fee.name,
    'amount', v_fee.amount,
    'currency', v_fee.currency,
    'createdCount', v_created_count,
    'skippedCount', v_skipped_count,
    'totalAmount', v_total_amount,
    'created', v_created,
    'skipped', v_skipped
  );
end;
$$;

comment on function public.admin_generate_invoices(uuid, uuid[], uuid, uuid, date, text) is
  'Admin-only bulk invoice generation for active enrollments matching a fee structure program; idempotent via open enrollment+fee uniqueness.';

revoke all on function public.admin_generate_invoices(
  uuid, uuid[], uuid, uuid, date, text
) from public;
revoke all on function public.admin_generate_invoices(
  uuid, uuid[], uuid, uuid, date, text
) from anon;

grant execute on function public.admin_generate_invoices(
  uuid, uuid[], uuid, uuid, date, text
) to authenticated;
