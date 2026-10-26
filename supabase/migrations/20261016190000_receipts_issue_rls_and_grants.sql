-- Receipts: atomic issue on settlement + admin/student SELECT RLS.
-- Forward-only. Requires explicit approval before Cloud apply.
--
-- Cloud (jrtvxxobntuhwsbcolvp) facts this migration assumes:
--   - public.receipts exists; UNIQUE(receipt_number), UNIQUE(payment_id).
--   - enforce_receipt_consistency requires payment status successful and
--     matching invoice_id / student_id / amount.
--   - settle_successful_payment: SECURITY INVOKER, owner postgres;
--     EXECUTE granted only to postgres + service_role (not authenticated/anon).
--   - admin_record_manual_payment (DEFINER) calls settle_successful_payment;
--     nested settle runs as postgres and can call this helper.
--
-- Nested execution model:
--   A) Manual admin path:
--      admin_record_manual_payment (SECURITY DEFINER, owner postgres)
--        → settle_successful_payment (SECURITY INVOKER) runs as postgres
--          → issue_receipt_for_settled_payment (SECURITY DEFINER) runs as postgres
--   B) Future trusted provider settlement:
--      service_role EXECUTE settle_successful_payment (INVOKER → service_role)
--        → must also have EXECUTE on issue_receipt_for_settled_payment
--          (DEFINER body still runs as postgres owner)
--   Ordinary authenticated/anon users never receive EXECUTE on either function.
--
-- Out of scope: Waafi API, webhooks, PDF storage, student self-pay UI, receipts DELETE.

-- ===========================================================================
-- 1) Issue receipt for a settled successful payment (idempotent)
-- ===========================================================================
create or replace function public.issue_receipt_for_settled_payment(
  p_payment_id uuid
)
returns public.receipts
language plpgsql
security definer
set search_path = public
as $$
declare
  v_payment public.payments%rowtype;
  v_existing public.receipts%rowtype;
  v_year text := to_char((timezone('utc', now())), 'YYYY');
  v_lock_key bigint;
  v_max_seq integer := 0;
  v_receipt_number text;
  v_receipt public.receipts%rowtype;
begin
  if p_payment_id is null then
    raise exception 'Payment is required'
      using errcode = '22023';
  end if;

  select *
    into v_payment
  from public.payments
  where id = p_payment_id
  for update;

  if not found then
    raise exception 'Payment % not found', p_payment_id
      using errcode = 'P0002';
  end if;

  if v_payment.status is distinct from 'successful' then
    raise exception
      'Receipt requires payment % to be successful (found status %)',
      p_payment_id, v_payment.status
      using errcode = '22023';
  end if;

  if v_payment.settled_at is null then
    raise exception
      'Receipt requires payment % to be settled',
      p_payment_id
      using errcode = '22023';
  end if;

  -- Idempotent: one receipt per payment (UNIQUE payment_id).
  select *
    into v_existing
  from public.receipts
  where payment_id = p_payment_id;

  if found then
    return v_existing;
  end if;

  -- Allocate REC-YYYY-nnn under advisory lock; UNIQUE(receipt_number) as backstop.
  v_lock_key := hashtextextended('ppc_receipt_number_' || v_year, 0);
  perform pg_advisory_xact_lock(v_lock_key);

  select coalesce(
    max((regexp_match(r.receipt_number, '^REC-' || v_year || '-([0-9]+)$'))[1]::integer),
    0
  )
    into v_max_seq
  from public.receipts r
  where r.receipt_number ~ ('^REC-' || v_year || '-[0-9]+$');

  v_receipt_number := 'REC-' || v_year || '-' || lpad((v_max_seq + 1)::text, 3, '0');

  begin
    insert into public.receipts (
      receipt_number,
      payment_id,
      invoice_id,
      student_id,
      amount,
      currency,
      issued_at,
      receipt_url
    )
    values (
      v_receipt_number,
      v_payment.id,
      v_payment.invoice_id,
      v_payment.student_id,
      v_payment.amount,
      v_payment.currency,
      now(),
      null
    )
    returning * into v_receipt;
  exception
    when unique_violation then
      -- Concurrent insert for same payment_id: return the winner.
      select *
        into v_receipt
      from public.receipts
      where payment_id = p_payment_id;

      if not found then
        raise;
      end if;
  end;

  return v_receipt;
end;
$$;

comment on function public.issue_receipt_for_settled_payment(uuid) is
  'Idempotent receipt issuance for a settled successful payment. Copies amount/currency from payment. No payment_transactions. Not callable by ordinary clients.';

revoke all on function public.issue_receipt_for_settled_payment(uuid) from public;
revoke all on function public.issue_receipt_for_settled_payment(uuid) from anon;
revoke all on function public.issue_receipt_for_settled_payment(uuid) from authenticated;

-- Minimal trusted EXECUTE: postgres (owner) + service_role for future provider settle path.
-- Do not grant to authenticated/anon.
grant execute on function public.issue_receipt_for_settled_payment(uuid) to service_role;

-- ===========================================================================
-- 2) settle_successful_payment — preserve behavior; issue receipt at end
-- ===========================================================================
-- Preserves: SECURITY INVOKER, locking, early return when already settled,
-- overpayment checks, invoice amount_paid/status, settled_at.
-- On early return (already settled), still ensures a receipt exists (idempotent).
create or replace function public.settle_successful_payment(p_payment_id uuid)
returns void
language plpgsql
as $$
declare
  v_payment public.payments%rowtype;
  v_invoice public.invoices%rowtype;
  v_outstanding numeric;
  v_new_amount_paid numeric;
  v_new_status text;
begin
  select *
  into v_payment
  from public.payments
  where id = p_payment_id
  for update;

  if not found then
    raise exception 'payment % not found', p_payment_id;
  end if;

  if v_payment.settled_at is not null then
    -- Already settled: do not re-apply amount_paid; still ensure receipt exists.
    perform public.issue_receipt_for_settled_payment(p_payment_id);
    return;
  end if;

  if v_payment.status is distinct from 'successful' then
    raise exception
      'payment % must have status successful to settle (found %)',
      p_payment_id, v_payment.status;
  end if;

  select *
  into v_invoice
  from public.invoices
  where id = v_payment.invoice_id
  for update;

  if v_invoice.status in ('draft', 'cancelled') then
    raise exception
      'cannot settle payment % against invoice % in status %',
      p_payment_id, v_invoice.id, v_invoice.status;
  end if;

  v_outstanding := v_invoice.amount - v_invoice.amount_paid;

  if v_payment.amount > v_outstanding then
    raise exception
      'payment amount % exceeds invoice % outstanding balance %',
      v_payment.amount, v_invoice.id, v_outstanding;
  end if;

  v_new_amount_paid := v_invoice.amount_paid + v_payment.amount;

  if v_new_amount_paid = 0 then
    v_new_status := 'unpaid';
  elsif v_new_amount_paid < v_invoice.amount then
    v_new_status := 'partially_paid';
  else
    v_new_status := 'paid';
  end if;

  update public.invoices
  set
    amount_paid = v_new_amount_paid,
    status = v_new_status
  where id = v_invoice.id;

  -- Mark settled before issuing receipt so consistency can require settled_at.
  update public.payments
  set settled_at = now()
  where id = p_payment_id;

  perform public.issue_receipt_for_settled_payment(p_payment_id);
end;
$$;

comment on function public.settle_successful_payment(uuid) is
  'Apply a successful payment to its invoice once; locks payment and invoice rows; issues a receipt atomically after settled_at is set.';

-- Preserve EXECUTE grants (CREATE OR REPLACE normally keeps ACLs; restate explicitly).
revoke all on function public.settle_successful_payment(uuid) from public;
revoke all on function public.settle_successful_payment(uuid) from anon;
revoke all on function public.settle_successful_payment(uuid) from authenticated;
grant execute on function public.settle_successful_payment(uuid) to service_role;
-- postgres retains EXECUTE as owner.

-- ===========================================================================
-- 3) Tighten consistency: receipt only for settled successful payments
-- ===========================================================================
-- Compatible with settle order: settled_at is set before issue_receipt insert.
create or replace function public.enforce_receipt_consistency()
returns trigger
language plpgsql
as $$
declare
  v_payment public.payments%rowtype;
begin
  select *
  into v_payment
  from public.payments
  where id = new.payment_id;

  if not found then
    raise exception 'payment % not found', new.payment_id;
  end if;

  if v_payment.status is distinct from 'successful' then
    raise exception
      'receipt requires payment % to be successful (found status %)',
      new.payment_id, v_payment.status;
  end if;

  if v_payment.settled_at is null then
    raise exception
      'receipt requires payment % to be settled',
      new.payment_id;
  end if;

  if new.invoice_id is distinct from v_payment.invoice_id then
    raise exception
      'receipt invoice_id % does not match payment % invoice_id %',
      new.invoice_id, new.payment_id, v_payment.invoice_id;
  end if;

  if new.student_id is distinct from v_payment.student_id then
    raise exception
      'receipt student_id % does not match payment % student_id %',
      new.student_id, new.payment_id, v_payment.student_id;
  end if;

  if new.amount is distinct from v_payment.amount then
    raise exception
      'receipt amount % must equal payment % amount %',
      new.amount, new.payment_id, v_payment.amount;
  end if;

  return new;
end;
$$;

-- ===========================================================================
-- 4) RLS — SELECT only (admin all; student own via student_profiles.user_id)
-- ===========================================================================
-- receipts.student_id references student_profiles(user_id) (= auth.uid() for the student).

create policy receipts_admin_select
  on public.receipts
  for select
  to authenticated
  using (public.is_admin());

create policy receipts_student_select
  on public.receipts
  for select
  to authenticated
  using (student_id = auth.uid());

grant select on table public.receipts to authenticated;

-- No INSERT/UPDATE/DELETE policies or grants for authenticated/anon.
revoke insert, update, delete on table public.receipts from authenticated;
revoke all on table public.receipts from anon;
