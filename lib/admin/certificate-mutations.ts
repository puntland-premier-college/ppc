/**
 * Admin certificate issue / revoke. Validation here gives clear messages; the
 * database RPCs enforce the same rules (admin only, completed enrollment,
 * balance override, one issued certificate per enrollment).
 */

import type { SupabaseClient } from "@supabase/supabase-js"

import { authorizeAdminCaller, type SessionLoader } from "@/lib/provisioning/authorize"
import { createClient } from "@/lib/supabase/server"

export type CertificateMutationDeps = {
  loadSession?: SessionLoader
  createSessionClient?: () => Promise<SupabaseClient>
}

export type IssueCertificateResult =
  | { ok: true; id: string; certificateNumber: string; message: string }
  | { ok: false; message: string }

export type RevokeCertificateResult = { ok: true; message: string } | { ok: false; message: string }

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
const DATE = /^\d{4}-\d{2}-\d{2}$/

function str(fd: FormData, key: string): string {
  const v = fd.get(key)
  return typeof v === "string" ? v.trim() : ""
}

function dbMessage(error: { code?: string; message?: string }, fallback: string): string {
  if (error.code === "42501") return "Admin access required."
  const msg = error.message ?? ""
  // RPC exceptions are written for people; anything else gets a generic message.
  if (/^(The|A |This|Student|Issue|Give|Reason|Enrollment|Certificate|Override)/.test(msg)) return msg
  return fallback
}

export async function runIssueCertificate(
  formData: FormData,
  deps: CertificateMutationDeps = {},
): Promise<IssueCertificateResult> {
  const authz = await authorizeAdminCaller(deps.loadSession, { section: "certificates", level: "manage" })
  if (!authz.ok) return { ok: false, message: authz.message }

  const enrollmentId = str(formData, "enrollmentId")
  const issuedDate = str(formData, "issuedDate")
  const overrideReason = str(formData, "overrideReason")

  if (!UUID.test(enrollmentId)) return { ok: false, message: "Choose a completed enrollment." }
  if (issuedDate && !DATE.test(issuedDate)) return { ok: false, message: "Issue date must be a valid date." }
  if (overrideReason.length > 500) return { ok: false, message: "Override reason must be 500 characters or fewer." }

  try {
    const supabase = await (deps.createSessionClient ?? createClient)()
    const { data, error } = await supabase.rpc("admin_issue_certificate", {
      p_enrollment_id: enrollmentId,
      p_issued_date: issuedDate || null,
      p_override_reason: overrideReason || null,
    })
    if (error) return { ok: false, message: dbMessage(error, "The certificate could not be issued.") }
    const row = (data ?? {}) as Record<string, unknown>
    const number = String(row.certificateNumber ?? "")
    return {
      ok: true,
      id: String(row.id ?? ""),
      certificateNumber: number,
      message: row.overridden
        ? `Certificate ${number} issued with a balance override.`
        : `Certificate ${number} issued.`,
    }
  } catch {
    return { ok: false, message: "The certificate could not be issued." }
  }
}

export async function runRevokeCertificate(
  formData: FormData,
  deps: CertificateMutationDeps = {},
): Promise<RevokeCertificateResult> {
  const authz = await authorizeAdminCaller(deps.loadSession, { section: "certificates", level: "manage" })
  if (!authz.ok) return { ok: false, message: authz.message }

  const certificateId = str(formData, "certificateId")
  const reason = str(formData, "reason")
  if (!UUID.test(certificateId)) return { ok: false, message: "Certificate is required." }
  if (reason.length < 5) return { ok: false, message: "Give a reason for revoking (at least 5 characters)." }
  if (reason.length > 500) return { ok: false, message: "Reason must be 500 characters or fewer." }

  try {
    const supabase = await (deps.createSessionClient ?? createClient)()
    const { data, error } = await supabase.rpc("admin_revoke_certificate", {
      p_certificate_id: certificateId,
      p_reason: reason,
    })
    if (error) return { ok: false, message: dbMessage(error, "The certificate could not be revoked.") }
    const number = String(((data ?? {}) as Record<string, unknown>).certificateNumber ?? "")
    return { ok: true, message: `Certificate ${number} revoked. It now fails public verification.` }
  } catch {
    return { ok: false, message: "The certificate could not be revoked." }
  }
}
