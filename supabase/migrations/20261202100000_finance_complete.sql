-- PPC Finance: complete the module.
--   1. Fee types + optional academic year / semester on fee structures.
--   2. Cash and bank transfer payments (provider 'manual'), notes, who received it.
--   3. Void a recorded payment (reverses the invoice, marks the receipt voided).
--   4. Student discounts / scholarships (percent or fixed), applied by invoice generation.
--   5. Overdue refresh for unpaid invoices past their due date (Africa/Mogadishu).
--   6. Students can read their own invoices (not drafts) and payments.
--
-- Forward-only. Existing rows keep working: defaults cover every new column.

-- ---------------------------------------------------------------------------
-- 1. Fee structures: type + period
-- ---------------------------------------------------------------------------
alter table public.fee_structures
  add column if not exists fee_type text not null default 'tuition'
    check (fee_type in ('tuition', 'registration', 'exam', 'library', 'lab', 'graduation', 'other')),
  add column if not exists academic_year_id uuid references public.academic_years (id) on delete restrict,
  add column if not exists semester_id uuid references public.semesters (id) on delete restrict;

do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'fee_structures_semester_requires_year') then
    alter table public.fee_structures
      add constraint fee_structures_semester_requires_year
      check (semester_id is null or academic_year_id is not null);
  end if;
end $$;

grant insert (fee_type, academic_year_id, semester_id) on table public.fee_structures to authenticated;
grant update (fee_type, academic_year_id, semester_id) on table public.fee_structures to authenticated;

-- ---------------------------------------------------------------------------
-- 2 + 3. Payments: cash / bank, notes, receiver, void
-- ---------------------------------------------------------------------------
alter table public.payments drop constraint if exists payments_payment_method_check;
alter table public.payments add constraint payments_payment_method_check
  check (payment_method in ('sahal', 'zaad', 'evc_plus', 'cash', 'bank_transfer'));

alter table public.payments drop constraint if exists payments_provider_check;
alter table public.payments add constraint payments_provider_check
  check (provider in ('waafi', 'manual'));

alter table public.payments drop constraint if exists payments_status_check;
alter table public.payments add constraint payments_status_check
  check (status in ('pending', 'processing', 'successful', 'failed', 'cancelled', 'refunded', 'voided'));

alter table public.payments
  add column if not exists notes text check (notes is null or char_length(notes) <= 500),
  add column if not exists received_by uuid references public.profiles (id) on delete set null,
  add column if not exists voided_at timestamptz,
  add column if not exists voided_by uuid references public.profiles (id) on delete set null,
  add column if not exists void_reason text;

alter table public.receipts
  add column if not exists voided_at timestamptz,
  add column if not exists void_reason text;

-- Receipt consistency is checked when a receipt is created or re-pointed,
-- not when it is only marked voided after its payment was voided.
create or replace function public.enforce_receipt_consistency()
returns trigger
language plpgsql
as $$
declare
  v_payment public.payments%rowtype;
begin
  if tg_op = 'UPDATE'
     and new.payment_id is not distinct from old.payment_id
     and new.invoice_id is not distinct from old.invoice_id
     and new.student_id is not distinct from old.student_id
     and new.amount is not distinct from old.amount then
    return new;
  end if;

  select * into v_payment from public.payments where id = new.payment_id;
  if not found then
    raise exception 'payment % not found', new.payment_id;
  end if;
  if v_payment.status is distinct from 'successful' then
    raise exception 'receipt requires payment % to be successful (found status %)', new.payment_id, v_payment.status;
  end if;
  if v_payment.settled_at is null then
    raise exception 'receipt requires payment % to be settled', new.payment_id;
  end if;
  if new.invoice_id is distinct from v_payment.invoice_id then
    raise exception 'receipt invoice_id % does not match payment % invoice_id %', new.invoice_id, new.payment_id, v_payment.invoice_id;
  end if;
  if new.student_id is distinct from v_payment.student_id then
    raise exception 'receipt student_id % does not match payment % student_id %', new.student_id, new.payment_id, v_payment.student_id;
  end if;
  if new.amount is distinct from v_payment.amount then
    raise exception 'receipt amount % must equal payment % amount %', new.amount, new.payment_id, v_payment.amount;
  end if;
  return new;
end;
$$;

-- Recording a payment: now accepts cash and bank transfer, plus a note.
drop function if exists public.admin_record_manual_payment(uuid, numeric, text, text);

create or replace function public.admin_record_manual_payment(
  p_invoice_id uuid,
  p_amount numeric,
  p_payment_method text,
  p_payment_reference text default null,
  p_notes text default null
)
returns jsonb
language plpgsql
security definer
set search_path to 'public'
as $$
declare
  v_invoice public.invoices%rowtype;
  v_outstanding numeric;
  v_year text := to_char((timezone('utc', now())), 'YYYY');
  v_max_seq integer := 0;
  v_reference text;
  v_payment_id uuid;
  v_method text;
  v_provider text;
  v_notes text;
begin
  if auth.uid() is null then
    raise exception 'Authentication required' using errcode = '42501';
  end if;
  if not public.is_admin() then
    raise exception 'Admin access required' using errcode = '42501';
  end if;
  if p_invoice_id is null then
    raise exception 'Invoice is required' using errcode = '22023';
  end if;
  if p_amount is null or p_amount <= 0 then
    raise exception 'Payment amount must be greater than zero' using errcode = '22023';
  end if;
  if round(p_amount, 2) <> p_amount then
    raise exception 'Payment amount can have at most two decimals' using errcode = '22023';
  end if;

  v_method := lower(trim(coalesce(p_payment_method, '')));
  if v_method not in ('sahal', 'zaad', 'evc_plus', 'cash', 'bank_transfer') then
    raise exception 'Payment method must be zaad, evc_plus, sahal, cash, or bank_transfer' using errcode = '22023';
  end if;
  v_provider := case when v_method in ('cash', 'bank_transfer') then 'manual' else 'waafi' end;

  v_notes := nullif(trim(coalesce(p_notes, '')), '');
  if v_notes is not null and char_length(v_notes) > 500 then
    raise exception 'Notes must be 500 characters or fewer' using errcode = '22023';
  end if;

  select * into v_invoice from public.invoices where id = p_invoice_id for update;
  if not found then
    raise exception 'Invoice not found' using errcode = 'P0002';
  end if;
  if v_invoice.status in ('draft', 'cancelled', 'paid') then
    raise exception 'Invoice status % cannot accept payments', v_invoice.status using errcode = '22023';
  end if;
  if upper(coalesce(v_invoice.currency, 'USD')) <> 'USD' then
    raise exception 'Only USD invoices are supported' using errcode = '22023';
  end if;

  v_outstanding := v_invoice.amount - v_invoice.amount_paid;
  if p_amount > v_outstanding then
    raise exception 'Payment amount % exceeds outstanding balance %', p_amount, v_outstanding using errcode = '22023';
  end if;

  v_reference := nullif(trim(coalesce(p_payment_reference, '')), '');
  if v_reference is null then
    perform pg_advisory_xact_lock(hashtextextended('ppc_admin_payment_reference_' || v_year, 0));
    select coalesce(max((regexp_match(p.payment_reference, '^ADMIN-PAY-' || v_year || '-([0-9]+)$'))[1]::integer), 0)
      into v_max_seq
    from public.payments p
    where p.payment_reference ~ ('^ADMIN-PAY-' || v_year || '-[0-9]+$');
    v_reference := 'ADMIN-PAY-' || v_year || '-' || lpad((v_max_seq + 1)::text, 3, '0');
  elsif length(v_reference) > 120 then
    raise exception 'Payment reference must be 120 characters or fewer' using errcode = '22023';
  end if;

  insert into public.payments (
    payment_reference, invoice_id, student_id, amount, currency, payment_method, provider,
    status, initiated_at, completed_at, notes, received_by
  ) values (
    v_reference, v_invoice.id, v_invoice.student_id, p_amount, v_invoice.currency, v_method, v_provider,
    'successful', now(), now(), v_notes, auth.uid()
  )
  returning id into v_payment_id;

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
    'provider', v_provider,
    'confirmationSource', 'admin_manual',
    'providerConfirmed', false
  );
exception
  when unique_violation then
    raise exception 'Payment reference already exists. Use a different reference or retry.' using errcode = '23505';
end;
$$;

-- Status an invoice should have for a given amount paid (Africa/Mogadishu calendar).
create or replace function public.invoice_status_for(p_amount numeric, p_paid numeric, p_due date)
returns text
language sql
stable
as $$
  select case
    when p_paid >= p_amount then 'paid'
    when p_due is not null and p_due < (now() at time zone 'Africa/Mogadishu')::date then 'overdue'
    when p_paid > 0 then 'partially_paid'
    else 'unpaid'
  end;
$$;

create or replace function public.admin_void_payment(p_payment_id uuid, p_reason text)
returns jsonb
language plpgsql
security definer
set search_path to 'public'
as $$
declare
  v_payment public.payments%rowtype;
  v_invoice public.invoices%rowtype;
  v_reason text := nullif(trim(coalesce(p_reason, '')), '');
  v_paid numeric;
  v_status text;
begin
  if not public.is_admin() then
    raise exception 'Admin access required' using errcode = '42501';
  end if;
  if v_reason is null or char_length(v_reason) < 5 then
    raise exception 'Give a reason for voiding (at least 5 characters)' using errcode = '22023';
  end if;
  if char_length(v_reason) > 500 then
    raise exception 'Reason must be 500 characters or fewer' using errcode = '22023';
  end if;

  select * into v_payment from public.payments where id = p_payment_id for update;
  if not found then
    raise exception 'Payment not found' using errcode = 'P0002';
  end if;
  if v_payment.status = 'voided' then
    raise exception 'This payment is already voided' using errcode = '22023';
  end if;
  if v_payment.status <> 'successful' or v_payment.settled_at is null then
    raise exception 'Only recorded (successful) payments can be voided' using errcode = '22023';
  end if;

  select * into v_invoice from public.invoices where id = v_payment.invoice_id for update;
  if v_invoice.status = 'cancelled' then
    raise exception 'The invoice is cancelled' using errcode = '22023';
  end if;

  v_paid := greatest(v_invoice.amount_paid - v_payment.amount, 0);
  v_status := public.invoice_status_for(v_invoice.amount, v_paid, v_invoice.due_date);

  update public.invoices set amount_paid = v_paid, status = v_status where id = v_invoice.id;
  update public.payments
    set status = 'voided', voided_at = now(), voided_by = auth.uid(), void_reason = v_reason
    where id = v_payment.id;
  update public.receipts set voided_at = now(), void_reason = v_reason where payment_id = v_payment.id;

  return jsonb_build_object(
    'paymentId', v_payment.id,
    'paymentReference', v_payment.payment_reference,
    'invoiceId', v_invoice.id,
    'invoiceStatus', v_status,
    'balance', v_invoice.amount - v_paid
  );
end;
$$;

-- ---------------------------------------------------------------------------
-- 4. Discounts / scholarships
-- ---------------------------------------------------------------------------
create table if not exists public.student_discounts (
  id uuid primary key default gen_random_uuid(),
  student_id uuid not null references public.student_profiles (user_id) on delete cascade,
  kind text not null check (kind in ('percent', 'fixed')),
  value numeric(12, 2) not null check (value > 0),
  -- null = applies to every fee type
  fee_type text check (fee_type is null or fee_type in ('tuition', 'registration', 'exam', 'library', 'lab', 'graduation', 'other')),
  reason text not null check (char_length(trim(reason)) >= 3 and char_length(reason) <= 300),
  status text not null default 'active' check (status in ('active', 'revoked')),
  created_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  revoked_at timestamptz,
  revoked_by uuid references public.profiles (id) on delete set null,
  revoke_reason text,
  constraint student_discounts_percent_range check (kind <> 'percent' or value <= 100)
);

-- One active discount per student per fee type (or one "all fees" discount).
create unique index if not exists student_discounts_one_active
  on public.student_discounts (student_id, coalesce(fee_type, '*'))
  where status = 'active';

alter table public.student_discounts enable row level security;
revoke all on table public.student_discounts from public, anon;
grant select on table public.student_discounts to authenticated;
grant all on table public.student_discounts to service_role;

drop policy if exists student_discounts_admin_select on public.student_discounts;
drop policy if exists student_discounts_own_select on public.student_discounts;
create policy student_discounts_admin_select on public.student_discounts
  for select to authenticated using (public.is_admin());
create policy student_discounts_own_select on public.student_discounts
  for select to authenticated using (student_id = auth.uid());

create or replace function public.admin_grant_discount(
  p_student_id uuid, p_kind text, p_value numeric, p_fee_type text, p_reason text
)
returns uuid
language plpgsql
security definer
set search_path to 'public'
as $$
declare
  v_id uuid;
begin
  if not public.is_admin() then
    raise exception 'Admin access required' using errcode = '42501';
  end if;
  if not exists (select 1 from public.student_profiles where user_id = p_student_id) then
    raise exception 'Student not found' using errcode = 'P0002';
  end if;
  if exists (
    select 1 from public.student_discounts
    where student_id = p_student_id and status = 'active'
      and coalesce(fee_type, '*') = coalesce(nullif(p_fee_type, ''), '*')
  ) then
    raise exception 'This student already has an active discount for that fee type. Revoke it first.' using errcode = '23505';
  end if;
  insert into public.student_discounts (student_id, kind, value, fee_type, reason, created_by)
  values (p_student_id, p_kind, p_value, nullif(p_fee_type, ''), trim(p_reason), auth.uid())
  returning id into v_id;
  return v_id;
end;
$$;

create or replace function public.admin_revoke_discount(p_discount_id uuid, p_reason text)
returns void
language plpgsql
security definer
set search_path to 'public'
as $$
begin
  if not public.is_admin() then
    raise exception 'Admin access required' using errcode = '42501';
  end if;
  update public.student_discounts
    set status = 'revoked', revoked_at = now(), revoked_by = auth.uid(),
        revoke_reason = nullif(trim(coalesce(p_reason, '')), '')
    where id = p_discount_id and status = 'active';
  if not found then
    raise exception 'Active discount not found' using errcode = 'P0002';
  end if;
end;
$$;

-- Invoices remember what was discounted. amount stays the payable (net) amount.
alter table public.invoices
  add column if not exists gross_amount numeric(12, 2),
  add column if not exists discount_amount numeric(12, 2) not null default 0 check (discount_amount >= 0),
  add column if not exists discount_id uuid references public.student_discounts (id) on delete set null;

do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'invoices_gross_matches_net') then
    alter table public.invoices add constraint invoices_gross_matches_net
      check (gross_amount is null or gross_amount = amount + discount_amount);
  end if;
end $$;

grant insert (gross_amount, discount_amount, discount_id) on table public.invoices to authenticated;

-- Invoice generation: honours the fee's period and applies the student's discount.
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
set search_path to 'public'
as $$
declare
  v_fee public.fee_structures%rowtype;
  v_year text := to_char((timezone('utc', now())), 'YYYY');
  v_max_seq integer := 0;
  v_seq integer;
  v_desc text;
  v_created jsonb := '[]'::jsonb;
  v_skipped jsonb := '[]'::jsonb;
  v_created_count integer := 0;
  v_skipped_count integer := 0;
  v_total_amount numeric := 0;
  v_total_discount numeric := 0;
  r record;
  v_invoice_id uuid;
  v_invoice_number text;
  v_candidate_count integer := 0;
  v_year_filter uuid;
  v_semester_filter uuid;
  v_discount public.student_discounts%rowtype;
  v_discount_amount numeric;
  v_net numeric;
begin
  if auth.uid() is null then
    raise exception 'Authentication required' using errcode = '42501';
  end if;
  if not public.is_admin() then
    raise exception 'Admin access required' using errcode = '42501';
  end if;
  if p_fee_structure_id is null then
    raise exception 'Fee structure is required' using errcode = '22023';
  end if;

  select * into v_fee from public.fee_structures where id = p_fee_structure_id for update;
  if not found then
    raise exception 'Fee structure not found' using errcode = 'P0002';
  end if;
  if v_fee.status is distinct from 'active' then
    raise exception 'Fee structure must be active' using errcode = '22023';
  end if;
  if v_fee.amount is null or v_fee.amount <= 0 then
    raise exception 'Fee structure amount must be greater than zero' using errcode = '22023';
  end if;

  -- A fee tied to a period only bills students in that period.
  v_year_filter := coalesce(p_academic_year_id, v_fee.academic_year_id);
  v_semester_filter := coalesce(p_semester_id, v_fee.semester_id);

  v_desc := nullif(trim(coalesce(p_description, '')), '');
  if v_desc is null then
    v_desc := v_fee.name;
  end if;
  if length(v_desc) > 500 then
    raise exception 'Description must be 500 characters or fewer' using errcode = '22023';
  end if;

  perform pg_advisory_xact_lock(hashtextextended('ppc_invoice_number_' || v_year, 0));
  select coalesce(max((regexp_match(i.invoice_number, '^INV-' || v_year || '-([0-9]+)$'))[1]::integer), 0)
    into v_max_seq
  from public.invoices i
  where i.invoice_number ~ ('^INV-' || v_year || '-[0-9]+$');
  v_seq := v_max_seq;

  for r in
    select e.id as enrollment_id, e.student_id, sp.student_number, pr.full_name as student_name
    from public.enrollments e
    join public.student_profiles sp on sp.user_id = e.student_id
    join public.profiles pr on pr.id = sp.user_id
    where e.program_id = v_fee.program_id
      and e.status = 'active'
      and e.student_id is not null
      and pr.status not in ('archived', 'suspended')
      and (p_enrollment_ids is null or e.id = any (p_enrollment_ids))
      and (v_year_filter is null or e.academic_year_id = v_year_filter)
      and (v_semester_filter is null or e.semester_id = v_semester_filter)
    order by sp.student_number
  loop
    v_candidate_count := v_candidate_count + 1;
    if v_candidate_count > 500 then
      raise exception 'Generation is limited to 500 enrollments per run. Narrow the selection and retry.' using errcode = '22023';
    end if;

    if exists (
      select 1 from public.invoices i
      where i.enrollment_id = r.enrollment_id and i.fee_structure_id = v_fee.id and i.status <> 'cancelled'
    ) then
      v_skipped_count := v_skipped_count + 1;
      v_skipped := v_skipped || jsonb_build_array(jsonb_build_object(
        'enrollmentId', r.enrollment_id, 'studentUserId', r.student_id, 'studentNumber', r.student_number,
        'studentName', r.student_name, 'reason', 'Open invoice already exists for this enrollment and fee structure'));
      continue;
    end if;

    -- Specific fee-type discount wins over an "all fees" discount.
    select * into v_discount
    from public.student_discounts d
    where d.student_id = r.student_id and d.status = 'active'
      and (d.fee_type = v_fee.fee_type or d.fee_type is null)
    order by (d.fee_type is null) asc
    limit 1;

    v_discount_amount := 0;
    if found then
      if v_discount.kind = 'percent' then
        v_discount_amount := round(v_fee.amount * v_discount.value / 100, 2);
      else
        v_discount_amount := least(v_discount.value, v_fee.amount);
      end if;
    else
      v_discount.id := null;
    end if;
    v_net := v_fee.amount - v_discount_amount;

    if v_net <= 0 then
      v_skipped_count := v_skipped_count + 1;
      v_skipped := v_skipped || jsonb_build_array(jsonb_build_object(
        'enrollmentId', r.enrollment_id, 'studentUserId', r.student_id, 'studentNumber', r.student_number,
        'studentName', r.student_name, 'reason', 'Fully covered by scholarship / discount'));
      continue;
    end if;

    v_seq := v_seq + 1;
    v_invoice_number := 'INV-' || v_year || '-' || lpad(v_seq::text, 3, '0');

    begin
      insert into public.invoices (
        invoice_number, student_id, enrollment_id, fee_structure_id, description,
        amount, gross_amount, discount_amount, discount_id, currency, due_date, status
      ) values (
        v_invoice_number, r.student_id, r.enrollment_id, v_fee.id, v_desc,
        v_net, v_fee.amount, v_discount_amount, v_discount.id, v_fee.currency, p_due_date, 'unpaid'
      )
      returning id into v_invoice_id;

      v_created_count := v_created_count + 1;
      v_total_amount := v_total_amount + v_net;
      v_total_discount := v_total_discount + v_discount_amount;
      v_created := v_created || jsonb_build_array(jsonb_build_object(
        'id', v_invoice_id, 'invoiceNumber', v_invoice_number, 'enrollmentId', r.enrollment_id,
        'studentUserId', r.student_id, 'studentNumber', r.student_number, 'studentName', r.student_name,
        'amount', v_net, 'discount', v_discount_amount));
    exception
      when unique_violation then
        v_skipped_count := v_skipped_count + 1;
        v_skipped := v_skipped || jsonb_build_array(jsonb_build_object(
          'enrollmentId', r.enrollment_id, 'studentUserId', r.student_id, 'studentNumber', r.student_number,
          'studentName', r.student_name, 'reason', 'Skipped due to concurrent duplicate protection'));
    end;
  end loop;

  return jsonb_build_object(
    'feeStructureId', v_fee.id, 'feeName', v_fee.name, 'amount', v_fee.amount, 'currency', v_fee.currency,
    'createdCount', v_created_count, 'skippedCount', v_skipped_count,
    'totalAmount', v_total_amount, 'totalDiscount', v_total_discount,
    'created', v_created, 'skipped', v_skipped);
end;
$$;

-- ---------------------------------------------------------------------------
-- 5. Overdue refresh (called when finance pages load; idempotent)
-- ---------------------------------------------------------------------------
create or replace function public.refresh_overdue_invoices()
returns integer
language plpgsql
security definer
set search_path to 'public'
as $$
declare
  v_count integer;
begin
  if not public.is_admin() then
    raise exception 'Admin access required' using errcode = '42501';
  end if;
  update public.invoices
    set status = 'overdue'
    where status in ('unpaid', 'partially_paid')
      and due_date is not null
      and due_date < (now() at time zone 'Africa/Mogadishu')::date
      and amount_paid < amount;
  get diagnostics v_count = row_count;
  return v_count;
end;
$$;

-- ---------------------------------------------------------------------------
-- 6. Students read their own invoices (not drafts) and payments
-- ---------------------------------------------------------------------------
drop policy if exists invoices_student_select on public.invoices;
create policy invoices_student_select on public.invoices
  for select to authenticated
  using (student_id = auth.uid() and status <> 'draft');

drop policy if exists payments_student_select on public.payments;
create policy payments_student_select on public.payments
  for select to authenticated
  using (student_id = auth.uid());

-- ---------------------------------------------------------------------------
-- Grants
-- ---------------------------------------------------------------------------
revoke all on function public.admin_record_manual_payment(uuid, numeric, text, text, text) from public, anon;
revoke all on function public.admin_void_payment(uuid, text) from public, anon;
revoke all on function public.admin_grant_discount(uuid, text, numeric, text, text) from public, anon;
revoke all on function public.admin_revoke_discount(uuid, text) from public, anon;
revoke all on function public.refresh_overdue_invoices() from public, anon;
revoke all on function public.admin_generate_invoices(uuid, uuid[], uuid, uuid, date, text) from public, anon;
grant execute on function public.admin_record_manual_payment(uuid, numeric, text, text, text) to authenticated;
grant execute on function public.admin_void_payment(uuid, text) to authenticated;
grant execute on function public.admin_grant_discount(uuid, text, numeric, text, text) to authenticated;
grant execute on function public.admin_revoke_discount(uuid, text) to authenticated;
grant execute on function public.refresh_overdue_invoices() to authenticated;
grant execute on function public.admin_generate_invoices(uuid, uuid[], uuid, uuid, date, text) to authenticated;
grant execute on function public.invoice_status_for(numeric, numeric, date) to authenticated;
