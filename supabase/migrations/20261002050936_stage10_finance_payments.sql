-- PPC Stage 10 — Finance, Payments & Waafi (database foundation only)
-- Tables: fee_structures, invoices, payments, payment_transactions, receipts
-- Preserves Stages 1–9. No seed data. No RLS policies. No live Waafi integration.
-- Reuses public.set_updated_at() from Stage 1.
--
-- Provider: waafi only. Methods: sahal, zaad, evc_plus.
-- Settlement: public.settle_successful_payment() applies successful payments once via settled_at.

-- ===========================================================================
-- PART A — fee_structures
-- ===========================================================================
create table public.fee_structures (
  id uuid primary key default gen_random_uuid(),
  program_id uuid not null
    references public.programs (id) on delete restrict,
  name text not null,
  description text,
  amount numeric not null
    check (amount > 0),
  currency text not null default 'USD',
  status text not null default 'active'
    check (status in ('active', 'inactive', 'archived')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index fee_structures_program_id_idx on public.fee_structures (program_id);
create index fee_structures_status_idx on public.fee_structures (status);

create trigger fee_structures_set_updated_at
  before update on public.fee_structures
  for each row
  execute function public.set_updated_at();

comment on table public.fee_structures is 'Reusable program fee definitions; not tied to a single student or enrollment.';

-- ===========================================================================
-- PART B — invoices
-- ===========================================================================
create table public.invoices (
  id uuid primary key default gen_random_uuid(),
  invoice_number text not null unique,
  student_id uuid not null
    references public.student_profiles (user_id) on delete restrict,
  enrollment_id uuid not null
    references public.enrollments (id) on delete restrict,
  fee_structure_id uuid
    references public.fee_structures (id) on delete restrict,
  description text not null,
  amount numeric not null
    check (amount > 0),
  amount_paid numeric not null default 0
    check (amount_paid >= 0),
  balance numeric generated always as (amount - amount_paid) stored,
  currency text not null default 'USD',
  due_date date,
  status text not null default 'unpaid'
    check (
      status in (
        'draft',
        'unpaid',
        'partially_paid',
        'paid',
        'overdue',
        'cancelled'
      )
    ),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint invoices_amount_paid_not_exceed_amount check (amount_paid <= amount),
  constraint invoices_status_payment_consistent check (
    (status = 'unpaid' and amount_paid = 0)
    or (status = 'partially_paid' and amount_paid > 0 and amount_paid < amount)
    or (status = 'paid' and amount_paid = amount)
    or status in ('draft', 'overdue', 'cancelled')
  )
);

create index invoices_student_id_idx on public.invoices (student_id);
create index invoices_enrollment_id_idx on public.invoices (enrollment_id);
create index invoices_fee_structure_id_idx on public.invoices (fee_structure_id);
create index invoices_status_idx on public.invoices (status);
create index invoices_due_date_idx on public.invoices (due_date);

create trigger invoices_set_updated_at
  before update on public.invoices
  for each row
  execute function public.set_updated_at();

comment on table public.invoices is 'Amount owed by a student for an enrollment; balance is derived from amount and amount_paid.';
comment on column public.invoices.balance is 'Generated: amount - amount_paid; authoritative, not client-supplied.';

create or replace function public.enforce_invoice_student_consistency()
returns trigger
language plpgsql
as $$
declare
  v_enrollment_student_id uuid;
begin
  select e.student_id
  into v_enrollment_student_id
  from public.enrollments e
  where e.id = new.enrollment_id;

  if not found then
    raise exception 'enrollment % not found', new.enrollment_id;
  end if;

  if new.student_id is distinct from v_enrollment_student_id then
    raise exception
      'invoice student_id % does not match enrollment % student_id %',
      new.student_id, new.enrollment_id, v_enrollment_student_id;
  end if;

  return new;
end;
$$;

create trigger invoices_student_consistency
  before insert or update of student_id, enrollment_id
  on public.invoices
  for each row
  execute function public.enforce_invoice_student_consistency();

-- ===========================================================================
-- PART C — payments
-- ===========================================================================
create table public.payments (
  id uuid primary key default gen_random_uuid(),
  payment_reference text not null unique,
  invoice_id uuid not null
    references public.invoices (id) on delete restrict,
  student_id uuid not null
    references public.student_profiles (user_id) on delete restrict,
  amount numeric not null
    check (amount > 0),
  currency text not null default 'USD',
  payment_method text not null
    check (payment_method in ('sahal', 'zaad', 'evc_plus')),
  provider text not null default 'waafi'
    check (provider = 'waafi'),
  status text not null default 'pending'
    check (
      status in (
        'pending',
        'processing',
        'successful',
        'failed',
        'cancelled',
        'refunded'
      )
    ),
  initiated_at timestamptz not null default now(),
  completed_at timestamptz,
  failure_reason text,
  settled_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index payments_invoice_id_idx on public.payments (invoice_id);
create index payments_student_id_idx on public.payments (student_id);
create index payments_status_idx on public.payments (status);
create index payments_payment_method_idx on public.payments (payment_method);
create index payments_provider_idx on public.payments (provider);

create trigger payments_set_updated_at
  before update on public.payments
  for each row
  execute function public.set_updated_at();

comment on table public.payments is 'Payment attempt against an invoice; Waafi is the sole provider.';
comment on column public.payments.settled_at is 'Set when payment amount is applied to invoice.amount_paid exactly once.';

create or replace function public.enforce_payment_student_consistency()
returns trigger
language plpgsql
as $$
declare
  v_invoice_student_id uuid;
begin
  select i.student_id
  into v_invoice_student_id
  from public.invoices i
  where i.id = new.invoice_id;

  if not found then
    raise exception 'invoice % not found', new.invoice_id;
  end if;

  if new.student_id is distinct from v_invoice_student_id then
    raise exception
      'payment student_id % does not match invoice % student_id %',
      new.student_id, new.invoice_id, v_invoice_student_id;
  end if;

  return new;
end;
$$;

create trigger payments_student_consistency
  before insert or update of student_id, invoice_id
  on public.payments
  for each row
  execute function public.enforce_payment_student_consistency();

-- Idempotent settlement: only successful, unsettled payments affect invoice.amount_paid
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

  update public.payments
  set settled_at = now()
  where id = p_payment_id;
end;
$$;

comment on function public.settle_successful_payment(uuid) is
  'Apply a successful payment to its invoice once; locks payment and invoice rows. Pending/failed payments do not call this.';

-- ===========================================================================
-- PART D — payment_transactions
-- ===========================================================================
create table public.payment_transactions (
  id uuid primary key default gen_random_uuid(),
  payment_id uuid not null
    references public.payments (id) on delete restrict,
  provider text not null default 'waafi'
    check (provider = 'waafi'),
  provider_transaction_id text,
  provider_reference text,
  status text not null default 'pending'
    check (status in ('pending', 'successful', 'failed')),
  request_payload jsonb,
  response_payload jsonb,
  error_code text,
  error_message text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create unique index payment_transactions_provider_txn_id_ux
  on public.payment_transactions (provider_transaction_id)
  where provider_transaction_id is not null;

create index payment_transactions_payment_id_idx on public.payment_transactions (payment_id);
create index payment_transactions_status_idx on public.payment_transactions (status);

create trigger payment_transactions_set_updated_at
  before update on public.payment_transactions
  for each row
  execute function public.set_updated_at();

comment on table public.payment_transactions is 'Waafi provider transaction audit; payloads are service-role only, never client RLS.';
comment on column public.payment_transactions.request_payload is 'Do not store API keys, passwords, or tokens.';

-- ===========================================================================
-- PART E — receipts
-- ===========================================================================
create table public.receipts (
  id uuid primary key default gen_random_uuid(),
  receipt_number text not null unique,
  payment_id uuid not null unique
    references public.payments (id) on delete restrict,
  invoice_id uuid not null
    references public.invoices (id) on delete restrict,
  student_id uuid not null
    references public.student_profiles (user_id) on delete restrict,
  amount numeric not null
    check (amount > 0),
  currency text not null default 'USD',
  issued_at timestamptz not null default now(),
  receipt_url text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index receipts_invoice_id_idx on public.receipts (invoice_id);
create index receipts_student_id_idx on public.receipts (student_id);
create index receipts_issued_at_idx on public.receipts (issued_at);
-- payment_id UNIQUE covers payment lookups

create trigger receipts_set_updated_at
  before update on public.receipts
  for each row
  execute function public.set_updated_at();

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

create trigger receipts_consistency
  before insert or update of payment_id, invoice_id, student_id, amount
  on public.receipts
  for each row
  execute function public.enforce_receipt_consistency();

comment on table public.receipts is 'Official receipt after successful payment; at most one per payment (UNIQUE payment_id).';

-- ===========================================================================
-- PART J — RLS lock-down
-- ===========================================================================
alter table public.fee_structures enable row level security;
alter table public.invoices enable row level security;
alter table public.payments enable row level security;
alter table public.payment_transactions enable row level security;
alter table public.receipts enable row level security;

revoke all on table public.fee_structures from anon, authenticated;
revoke all on table public.invoices from anon, authenticated;
revoke all on table public.payments from anon, authenticated;
revoke all on table public.payment_transactions from anon, authenticated;
revoke all on table public.receipts from anon, authenticated;

revoke all on function public.settle_successful_payment(uuid) from public;
grant execute on function public.settle_successful_payment(uuid) to service_role;
