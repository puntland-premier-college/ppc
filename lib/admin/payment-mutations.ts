/**
 * Server-only admin payment recording via admin_record_manual_payment RPC.
 * Never import from Client Components. Never use service_role client.
 * Never write invoices.amount_paid from the app — settlement owns that.
 */

import type { SupabaseClient } from "@supabase/supabase-js"

import { toDbPaymentMethod } from "@/lib/admin/payment-shared"
import {
  authorizeAdminCaller,
  type SessionLoader,
} from "@/lib/provisioning/authorize"
import { createClient } from "@/lib/supabase/server"

export type PaymentMutationCode =
  | "forbidden"
  | "validation"
  | "not_found"
  | "duplicate"
  | "db_error"
  | "privilege"
  | "migration_required"

export type PaymentMutationResult =
  | {
      ok: true
      message: string
      id: string
      paymentReference?: string
      invoiceId?: string
    }
  | { ok: false; code: PaymentMutationCode; message: string }

export type PaymentMutationDeps = {
  loadSession?: SessionLoader
  createSessionClient?: () => Promise<SupabaseClient>
}

function str(formData: FormData, key: string): string {
  const value = formData.get(key)
  return typeof value === "string" ? value : ""
}

/** Build success copy from RPC JSON. Absent fields never imply provider confirmation. */
export function manualPaymentSuccessMessage(
  payload: Record<string, unknown>,
): string {
  const source = payload.confirmationSource
  const providerConfirmed = payload.providerConfirmed
  if (source === "admin_manual" && providerConfirmed === false) {
    return "Admin-confirmed payment recorded and settled. This payment was not provider-confirmed."
  }
  return "Payment recorded and settled successfully."
}

async function resolveClient(
  deps: PaymentMutationDeps,
): Promise<SupabaseClient> {
  if (deps.createSessionClient) return deps.createSessionClient()
  return createClient()
}

export async function runRecordManualPayment(
  formData: FormData,
  deps: PaymentMutationDeps = {},
): Promise<PaymentMutationResult> {
  const authz = await authorizeAdminCaller(deps.loadSession, { section: "finance", level: "manage" })
  if (!authz.ok) {
    return { ok: false, code: "forbidden", message: authz.message }
  }

  const invoiceId = str(formData, "invoiceId").trim()
  const amountRaw = str(formData, "amount").trim()
  const method = toDbPaymentMethod(str(formData, "paymentMethod"))
  const reference = str(formData, "paymentReference").trim()
  const notes = str(formData, "notes").trim()

  if (notes.length > 500) {
    return { ok: false, code: "validation", message: "Notes must be 500 characters or fewer." }
  }
  if (!invoiceId) {
    return { ok: false, code: "validation", message: "Invoice is required." }
  }

  const amount = Number.parseFloat(amountRaw)
  if (!amountRaw || !Number.isFinite(amount) || amount <= 0) {
    return {
      ok: false,
      code: "validation",
      message: "Payment amount must be a number greater than zero.",
    }
  }
  const decimalPart = amountRaw.includes(".") ? amountRaw.split(".")[1] ?? "" : ""
  if (decimalPart.length > 2) {
    return {
      ok: false,
      code: "validation",
      message: "Amount may have at most two decimal places.",
    }
  }
  if (!method) {
    return {
      ok: false,
      code: "validation",
      message: "Payment method must be Zaad, EVC Plus, Sahal, Cash, or Bank transfer.",
    }
  }
  if (reference.length > 120) {
    return {
      ok: false,
      code: "validation",
      message: "Payment reference must be 120 characters or fewer.",
    }
  }

  try {
    const supabase = await resolveClient(deps)

    // Re-read invoice from DB — never trust client balance/status.
    const { data: invoice, error: invoiceError } = await supabase
      .from("invoices")
      .select("id, amount, amount_paid, balance, status, currency")
      .eq("id", invoiceId)
      .maybeSingle()

    if (invoiceError) {
      const msg = (invoiceError.message ?? "").toLowerCase()
      if (msg.includes("permission") || msg.includes("privilege")) {
        return {
          ok: false,
          code: "privilege",
          message: "Invoice could not be verified for payment.",
        }
      }
      return {
        ok: false,
        code: "db_error",
        message: "Invoice could not be verified for payment.",
      }
    }
    if (!invoice) {
      return { ok: false, code: "not_found", message: "Invoice not found." }
    }

    const status = String((invoice as { status?: string }).status ?? "")
    if (status === "draft" || status === "cancelled" || status === "paid") {
      return {
        ok: false,
        code: "validation",
        message: `Invoice status ${status} cannot accept payments.`,
      }
    }

    const balance = Number(
      (invoice as { balance?: number | string }).balance ??
        Number((invoice as { amount?: number }).amount) -
          Number((invoice as { amount_paid?: number }).amount_paid),
    )
    if (!Number.isFinite(balance) || balance <= 0) {
      return {
        ok: false,
        code: "validation",
        message: "Invoice has no outstanding balance.",
      }
    }
    if (amount > balance) {
      return {
        ok: false,
        code: "validation",
        message: `Payment amount exceeds outstanding balance (${balance}).`,
      }
    }

    const { data, error } = await supabase.rpc("admin_record_manual_payment", {
      p_invoice_id: invoiceId,
      p_amount: amount,
      p_payment_method: method,
      p_payment_reference: reference || null,
      p_notes: notes || null,
    })

    if (error) {
      const msg = (error.message ?? "").toLowerCase()
      const code = error.code ?? ""
      if (
        code === "42883" ||
        msg.includes("could not find the function") ||
        (msg.includes("admin_record_manual_payment") &&
          msg.includes("does not exist"))
      ) {
        return {
          ok: false,
          code: "migration_required",
          message:
            "Recording payments requires the payments admin migration (admin_record_manual_payment RPC + payments SELECT grants). Apply supabase/migrations/20261016180000_payments_admin_rls_and_record_rpc.sql, then retry.",
        }
      }
      if (code === "23505" || msg.includes("already exists") || msg.includes("duplicate")) {
        return {
          ok: false,
          code: "duplicate",
          message:
            "Payment reference already exists. Use a different reference or leave it blank to auto-generate.",
        }
      }
      if (
        msg.includes("exceeds outstanding") ||
        msg.includes("cannot accept") ||
        msg.includes("must be") ||
        msg.includes("required")
      ) {
        return {
          ok: false,
          code: "validation",
          message: error.message || "Payment could not be recorded.",
        }
      }
      if (
        code === "42501" ||
        msg.includes("admin access") ||
        msg.includes("authentication")
      ) {
        return {
          ok: false,
          code: "forbidden",
          message: error.message || "Admin access required.",
        }
      }
      if (msg.includes("not found")) {
        return { ok: false, code: "not_found", message: "Invoice not found." }
      }
      return {
        ok: false,
        code: "db_error",
        message: error.message || "Payment could not be recorded.",
      }
    }

    const payload =
      typeof data === "string"
        ? (JSON.parse(data) as Record<string, unknown>)
        : ((data ?? {}) as Record<string, unknown>)

    const id = String(payload.id ?? "")
    if (!id) {
      return {
        ok: false,
        code: "db_error",
        message: "Payment was not returned after settlement.",
      }
    }

    return {
      ok: true,
      id,
      paymentReference: payload.paymentReference
        ? String(payload.paymentReference)
        : undefined,
      invoiceId: payload.invoiceId ? String(payload.invoiceId) : invoiceId,
      message: manualPaymentSuccessMessage(payload),
    }
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Payment could not be recorded."
    if (message.toLowerCase().includes("does not exist")) {
      return {
        ok: false,
        code: "migration_required",
        message:
          "Recording payments requires the payments admin migration. Apply 20261016180000_payments_admin_rls_and_record_rpc.sql, then retry.",
      }
    }
    return { ok: false, code: "db_error", message }
  }
}

/**
 * Void (reverse) a recorded payment: the invoice balance goes back up and the
 * receipt is marked voided. A reason is required and kept on the payment.
 */
export async function runVoidPayment(
  formData: FormData,
  deps: PaymentMutationDeps = {},
): Promise<PaymentMutationResult> {
  const authz = await authorizeAdminCaller(deps.loadSession, { section: "finance", level: "manage" })
  if (!authz.ok) {
    return { ok: false, code: "forbidden", message: authz.message }
  }
  const paymentId = str(formData, "paymentId").trim()
  const reason = str(formData, "reason").trim()
  if (!paymentId) {
    return { ok: false, code: "validation", message: "Payment is required." }
  }
  if (reason.length < 5) {
    return { ok: false, code: "validation", message: "Give a reason for voiding (at least 5 characters)." }
  }
  if (reason.length > 500) {
    return { ok: false, code: "validation", message: "Reason must be 500 characters or fewer." }
  }
  try {
    const supabase = await resolveClient(deps)
    const { data, error } = await supabase.rpc("admin_void_payment", {
      p_payment_id: paymentId,
      p_reason: reason,
    })
    if (error) {
      const msg = error.message ?? ""
      if (error.code === "42501") return { ok: false, code: "forbidden", message: "Admin access required." }
      if (/not found/i.test(msg)) return { ok: false, code: "not_found", message: "Payment not found." }
      return { ok: false, code: "validation", message: msg || "The payment could not be voided." }
    }
    const payload = (data ?? {}) as Record<string, unknown>
    const reference = String(payload.paymentReference ?? "")
    const balance = Number(payload.balance ?? 0).toFixed(2)
    return {
      ok: true,
      id: paymentId,
      paymentReference: reference || undefined,
      invoiceId: payload.invoiceId ? String(payload.invoiceId) : undefined,
      message: "Payment " + reference + " voided. The invoice balance is now USD " + balance + ".",
    }
  } catch {
    return { ok: false, code: "db_error", message: "The payment could not be voided." }
  }
}
