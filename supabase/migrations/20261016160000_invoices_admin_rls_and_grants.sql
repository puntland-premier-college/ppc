-- Admin RLS + authenticated grants for public.invoices.
-- Forward-only. Not applied by the Invoices UI task — requires explicit approval.
--
-- Cloud verification (before this migration):
--   - Table exists (Stage 10) with RLS enabled.
--   - 0 policies on invoices.
--   - authenticated has no privileges (Stage 10 REVOKE ALL).
--   - balance is GENERATED (amount - amount_paid); amount_paid settled by
--     settle_successful_payment — not granted for client UPDATE.
--   - service_role retains full access.
--
-- This migration:
--   1) Adds admin-only SELECT/INSERT/UPDATE policies via is_admin().
--   2) Restores table SELECT + column-scoped INSERT/UPDATE for authenticated.
--
-- Out of scope: anon, DELETE, payments, payment_transactions, receipts,
-- student/instructor invoice policies, amount_paid / balance writes.

-- ===========================================================================
-- RLS — admin only
-- ===========================================================================
create policy invoices_admin_select
  on public.invoices
  for select
  to authenticated
  using (public.is_admin());

create policy invoices_admin_insert
  on public.invoices
  for insert
  to authenticated
  with check (public.is_admin());

create policy invoices_admin_update
  on public.invoices
  for update
  to authenticated
  using (public.is_admin())
  with check (public.is_admin());

-- No student/instructor policies in this migration.
-- No DELETE.

-- ===========================================================================
-- Grants — authenticated (RLS remains the row boundary)
-- ===========================================================================
grant select on table public.invoices to authenticated;

-- Insertable columns only. balance is generated; amount_paid uses DEFAULT 0
-- and remains settlement-owned (not insertable/updatable by authenticated).
grant insert (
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
  on table public.invoices
  to authenticated;

-- Editable metadata / lifecycle. Do NOT grant UPDATE on amount_paid or amount
-- here so browser sessions cannot forge paid balances. Amount changes after
-- payments exist should be a deliberate future migration if required.
grant update (
  fee_structure_id,
  description,
  due_date,
  status
)
  on table public.invoices
  to authenticated;
