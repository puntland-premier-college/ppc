/**
 * Admin scholarships / discounts for one student. Writes go through admin-only
 * RPCs (admin_grant_discount / admin_revoke_discount); RLS scopes reads.
 */

import type { SupabaseClient } from "@supabase/supabase-js"

import { toDbFeeType } from "@/lib/admin/fee-shared"
import { authorizeAdminCaller, type SessionLoader } from "@/lib/provisioning/authorize"
import { createClient } from "@/lib/supabase/server"

export type DiscountResult = { ok: true; message: string } | { ok: false; message: string }

type Deps = { loadSession?: SessionLoader; createSessionClient?: () => Promise<SupabaseClient> }

const s = (fd: FormData, k: string) => {
  const v = fd.get(k)
  return typeof v === "string" ? v.trim() : ""
}

export async function runGrantDiscount(formData: FormData, deps: Deps = {}): Promise<DiscountResult> {
  const authz = await authorizeAdminCaller(deps.loadSession, { section: "finance", level: "manage" })
  if (!authz.ok) return { ok: false, message: authz.message }

  const studentUserId = s(formData, "studentUserId")
  const kind = s(formData, "kind")
  const value = Number.parseFloat(s(formData, "value"))
  const feeTypeRaw = s(formData, "feeType")
  const reason = s(formData, "reason")

  if (!studentUserId) return { ok: false, message: "Student is required." }
  if (kind !== "percent" && kind !== "fixed") return { ok: false, message: "Choose percent or fixed amount." }
  if (!Number.isFinite(value) || value <= 0) return { ok: false, message: "Enter a value greater than zero." }
  if (kind === "percent" && value > 100) return { ok: false, message: "A percentage cannot be more than 100." }
  if (Math.round(value * 100) / 100 !== value) return { ok: false, message: "Use at most two decimals." }
  const feeType = feeTypeRaw ? toDbFeeType(feeTypeRaw) : null
  if (feeTypeRaw && !feeType) return { ok: false, message: "Unknown fee type." }
  if (reason.length < 3) return { ok: false, message: "Give a reason (e.g. Merit scholarship)." }
  if (reason.length > 300) return { ok: false, message: "Reason must be 300 characters or fewer." }

  try {
    const supabase = await (deps.createSessionClient ?? createClient)()
    const { error } = await supabase.rpc("admin_grant_discount", {
      p_student_id: studentUserId,
      p_kind: kind,
      p_value: value,
      p_fee_type: feeType,
      p_reason: reason,
    })
    if (error) return { ok: false, message: error.message || "The discount could not be saved." }
    const what = kind === "percent" ? `${value}%` : `USD ${value.toFixed(2)}`
    return { ok: true, message: `${what} discount added. It applies to invoices generated from now on.` }
  } catch {
    return { ok: false, message: "The discount could not be saved." }
  }
}

export async function runRevokeDiscount(formData: FormData, deps: Deps = {}): Promise<DiscountResult> {
  const authz = await authorizeAdminCaller(deps.loadSession, { section: "finance", level: "manage" })
  if (!authz.ok) return { ok: false, message: authz.message }
  const discountId = s(formData, "discountId")
  const reason = s(formData, "reason")
  if (!discountId) return { ok: false, message: "Discount is required." }
  try {
    const supabase = await (deps.createSessionClient ?? createClient)()
    const { error } = await supabase.rpc("admin_revoke_discount", { p_discount_id: discountId, p_reason: reason || null })
    if (error) return { ok: false, message: error.message || "The discount could not be revoked." }
    return { ok: true, message: "Discount revoked. Invoices already issued keep their discount." }
  } catch {
    return { ok: false, message: "The discount could not be revoked." }
  }
}
