-- Admin payments SELECT + secure ADMIN-CONFIRMED manual payment recording RPC.
-- Forward-only. Requires explicit approval before Cloud apply.
--
-- ============================================================================
--   A. Admin-recorded manual payment (THIS migration):
--      An authenticated admin records a payment ONLY after confirming money was
--      actually received or independently verified (office / bank / mobile money
--      received outside the app). No Waafi/Sahal/Zaad/EVC Plus API is called.
--      No payment_transactions row is created (no fabricated provider confirmation).
--
--   B. Future provider-integrated payments (NOT this migration):
--      Sahal / Zaad / EVC Plus via Waafi (or direct) with pending → successful/failed,
--      trusted webhook verification, provider txn ids, and settlement only after
--      provider success. Recommend a separate later migration (see project report).
--
-- Cloud verification (jrtvxxobntuhwsbcolvp, read-only):
--   - payments has initiated_at, completed_at; provider CHECK = 'waafi' only.
--   - payment_method CHECK = sahal | zaad | evc_plus (channel used to receive money).
--   - settle_successful_payment: SECURITY INVOKER, owner postgres; sets settled_at;
--     early-return if settled_at IS NOT NULL (no double-apply).
--   - Nested settle from this SECURITY DEFINER (postgres) runs as postgres — OK.
--   - authenticated has no INSERT/UPDATE on payments and no amount_paid UPDATE.
--
-- Schema note on provider='waafi':
--   The sole allowed DB value today. For manual admin recordings it means
--   "stored in the PPC finance model that uses Waafi as the planned integration
--   layer" — NOT that a provider API confirmed the payment. Distinction cues:
--     - auto reference prefix ADMIN-PAY-YYYY-nnn
--     - RPC response confirmationSource = 'admin_manual'
--     - no payment_transactions insert
--
-- Known settle behavior (pre-existing):
--   Settling overdue rewrites status to unpaid|partially_paid|paid (overdue lost).
--   Fix in a separate migration if product requires preserving overdue.
--
-- Out of scope: Waafi API, webhooks, receipts, student self-pay, new provider enums.

-- ===========================================================================
-- 1) RLS — admin SELECT only
-- ===========================================================================
create policy payments_admin_select
  on public.payments
  for select
  to authenticated
  using (public.is_admin());

-- No INSERT/UPDATE/DELETE policies for authenticated.
-- Writes go only through admin_record_manual_payment (SECURITY DEFINER).

-- ===========================================================================
-- 2) Grants — SELECT only for authenticated
-- ===========================================================================
grant select on table public.payments to authenticated;

-- ===========================================================================
-- 3) Atomic admin-confirmed manual payment + settlement
-- ===========================================================================
create or replace function public.admin_record_manual_payment(
  p_invoice_id uuid,
  p_amount numeric,
  p_payment_method text,
  p_payment_reference text default null
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_invoice public.invoices%rowtype;
  v_outstanding numeric;
  v_year text := to_char((timezone('utc', now())), 'YYYY');
  v_lock_key bigint;
  v_max_seq integer := 0;
  v_reference text;
  v_payment_id uuid;
  v_method text;
  v_prefix text;
begin
  -- Caller must be an authenticated PPC admin. This RPC records an
  -- admin-confirmed receipt of funds — not a provider callback.
  if auth.uid() is null then
    raise exception 'Authentication required'
      using errcode = '42501';
  end if;

  if not public.is_admin() then
    raise exception 'Admin access required'
      using errcode = '42501';
  end if;

  if p_invoice_id is null then
    raise exception 'Invoice is required'
      using errcode = '22023';
  end if;

  if p_amount is null or p_amount <= 0 then
    raise exception 'Payment amount must be greater than zero'
      using errcode = '22023';
  end if;

  -- Method = how money was received (mobile money brand). Not a provider API proof.
  v_method := lower(trim(coalesce(p_payment_method, '')));
  if v_method not in ('sahal', 'zaad', 'evc_plus') then
    raise exception 'Payment method must be sahal, zaad, or evc_plus'
      using errcode = '22023';
  end if;

  -- Lock invoice; recompute outstanding server-side (never trust client balance).
  select *
    into v_invoice
  from public.invoices
  where id = p_invoice_id
  for update;

  if not found then
    raise exception 'Invoice not found'
      using errcode = 'P0002';
  end if;

  if v_invoice.status in ('draft', 'cancelled', 'paid') then
    raise exception 'Invoice status % cannot accept payments', v_invoice.status
      using errcode = '22023';
  end if;

  if upper(coalesce(v_invoice.currency, 'USD')) <> 'USD' then
    raise exception 'Only USD invoices are supported'
      using errcode = '22023';
  end if;

  v_outstanding := v_invoice.amount - v_invoice.amount_paid;
  if p_amount > v_outstanding then
    raise exception
      'Payment amount % exceeds outstanding balance %',
      p_amount, v_outstanding
      using errcode = '22023';
  end if;

  -- References: auto ADMIN-PAY-YYYY-nnn (advisory lock) OR admin-supplied unique text.
  -- Unique(payment_reference) enforces global uniqueness for concurrent retries.
  v_reference := nullif(trim(coalesce(p_payment_reference, '')), '');
  v_prefix := 'ADMIN-PAY-' || v_year || '-';

  if v_reference is null then
    v_lock_key := hashtextextended('ppc_admin_payment_reference_' || v_year, 0);
    perform pg_advisory_xact_lock(v_lock_key);

    select coalesce(
      max((regexp_match(p.payment_reference, '^ADMIN-PAY-' || v_year || '-([0-9]+)$'))[1]::integer),
      0
    )
      into v_max_seq
    from public.payments p
    where p.payment_reference ~ ('^ADMIN-PAY-' || v_year || '-[0-9]+$');

    v_reference := v_prefix || lpad((v_max_seq + 1)::text, 3, '0');
  else
    if length(v_reference) > 120 then
      raise exception 'Payment reference must be 120 characters or fewer'
        using errcode = '22023';
    end if;
  end if;

  -- Insert successful payment. provider='waafi' is the only CHECK-allowed value.
  -- Intentionally NO insert into payment_transactions (would imply provider proof).
  insert into public.payments (
    payment_reference,
    invoice_id,
    student_id,
    amount,
    currency,
    payment_method,
    provider,
    status,
    initiated_at,
    completed_at
  )
  values (
    v_reference,
    v_invoice.id,
    v_invoice.student_id,
    p_amount,
    v_invoice.currency,
    v_method,
    'waafi',
    'successful',
    now(),
    now()
  )
  returning id into v_payment_id;

  -- Settlement owns amount_paid / status / settled_at (idempotent).
  perform public.settle_successful_payment(v_payment_id);

  return jsonb_build_object(
    'id', v_payment_id,
    'paymentReference', v_reference,
    'invoiceId', v_invoice.id,
    'invoiceNumber', v_invoice.invoice_number,
    'studentId', v_invoice.student_id,
    'amount', p_amount,
    'currency', v_invoice.currency,
    'paymentMethod', v_method,
    'status', 'successful',
    'provider', 'waafi',
    'confirmationSource', 'admin_manual',
    'providerConfirmed', false
  );
exception
  when unique_violation then
    raise exception 'Payment reference already exists. Use a different reference or retry.'
      using errcode = '23505';
end;
$$;

comment on function public.admin_record_manual_payment(uuid, numeric, text, text) is
  'Admin-confirmed manual payment after funds verified offline. Inserts successful payment + settle_successful_payment. No Waafi API. No payment_transactions row. provider=waafi is schema-only.';

revoke all on function public.admin_record_manual_payment(
  uuid, numeric, text, text
) from public;
revoke all on function public.admin_record_manual_payment(
  uuid, numeric, text, text
) from anon;

grant execute on function public.admin_record_manual_payment(
  uuid, numeric, text, text
) to authenticated;
