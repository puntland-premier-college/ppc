-- Admin RLS + authenticated grants for public.fee_structures.
-- Forward-only. Not applied by the Fees UI task — requires explicit approval.
--
-- Cloud verification (before this migration):
--   - Table exists (Stage 10) with RLS enabled.
--   - No policies on fee_structures (or other finance tables).
--   - authenticated has no privileges (Stage 10 REVOKE ALL).
--   - service_role retains full access.
--
-- This migration:
--   1) Adds admin-only SELECT/INSERT/UPDATE policies via is_admin().
--   2) Restores column-scoped INSERT/UPDATE + table SELECT for authenticated.
--
-- Out of scope: anon, DELETE, invoices/payments/receipts, student/instructor access.
-- Students do not need fee_structures SELECT for the Fees admin module.

-- ===========================================================================
-- RLS — admin only
-- ===========================================================================
create policy fee_structures_admin_select
  on public.fee_structures
  for select
  to authenticated
  using (public.is_admin());

create policy fee_structures_admin_insert
  on public.fee_structures
  for insert
  to authenticated
  with check (public.is_admin());

create policy fee_structures_admin_update
  on public.fee_structures
  for update
  to authenticated
  using (public.is_admin())
  with check (public.is_admin());

-- No student/instructor policies. No DELETE.

-- ===========================================================================
-- Grants — authenticated (RLS remains the row boundary)
-- ===========================================================================
grant select on table public.fee_structures to authenticated;

grant insert (
  program_id,
  name,
  description,
  amount,
  currency,
  status
)
  on table public.fee_structures
  to authenticated;

grant update (
  program_id,
  name,
  description,
  amount,
  currency,
  status
)
  on table public.fee_structures
  to authenticated;
