-- PPC Certificates — authenticated SELECT grant for existing RLS Phase 7.
-- Forward-only. Does NOT change RLS policies, schema, or triggers.
--
-- RLS Phase 7 created SELECT policies on public.certificates:
--   certificates_select_own   (student reads own rows)
--   certificates_admin_select (admin reads all rows)
-- but the authenticated role never received the table-level SELECT grant,
-- so every read failed with "permission denied" before RLS was evaluated.
-- The admin overview "Certificates issued" card depends on this read.
--
-- Only SELECT is granted. No app code writes certificates yet; INSERT / UPDATE
-- grants stay withheld until a certificate-issuing flow exists.
-- anon receives nothing.

grant select on table public.certificates to authenticated;
