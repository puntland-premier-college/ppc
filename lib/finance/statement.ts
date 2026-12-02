/**
 * One student's finance statement: invoices, payments, receipts, discounts and totals.
 * Uses the caller's session client, so RLS decides scope: admins see any student,
 * a student sees only their own (and never draft invoices).
 */

import type { SupabaseClient } from "@supabase/supabase-js"

import { createClient } from "@/lib/supabase/server"

export type StatementInvoice = {
  id: string
  number: string
  description: string
  feeType: string
  period: string
  gross: number
  discount: number
  amount: number
  paid: number
  balance: number
  dueDate: string | null
  status: string
  createdAt: string
}

export type StatementPayment = {
  id: string
  reference: string
  invoiceId: string
  invoiceNumber: string
  amount: number
  method: string
  status: string
  recordedAt: string
  notes: string | null
  voidReason: string | null
  receiptId: string | null
  receiptNumber: string | null
}

export type StatementDiscount = {
  id: string
  kind: "percent" | "fixed"
  value: number
  feeType: string | null
  reason: string
  status: "active" | "revoked"
  createdAt: string
  revokedAt: string | null
  revokeReason: string | null
}

export type StudentStatement = {
  invoices: StatementInvoice[]
  payments: StatementPayment[]
  discounts: StatementDiscount[]
  totals: {
    billed: number
    discounts: number
    paid: number
    balance: number
    overdue: number
    openInvoices: number
  }
}

export type StatementResult = { ok: true; statement: StudentStatement } | { ok: false; message: string }

type Row = Record<string, unknown>

const n = (v: unknown) => {
  const x = typeof v === "number" ? v : Number.parseFloat(String(v ?? "0"))
  return Number.isFinite(x) ? x : 0
}
const s = (v: unknown) => (typeof v === "string" ? v : v == null ? "" : String(v))
const one = (v: unknown): Row | null => (Array.isArray(v) ? ((v[0] as Row) ?? null) : ((v as Row) ?? null))

/** Today in Mogadishu as YYYY-MM-DD (overdue is a calendar-date question). */
export function eatToday(now = new Date()): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Africa/Mogadishu" }).format(now)
}

/** Display status: unpaid/partly paid invoices past their due date count as overdue. */
export function effectiveInvoiceStatus(status: string, balance: number, dueDate: string | null, today = eatToday()): string {
  if (status === "cancelled" || status === "draft") return status
  if (balance <= 0) return "paid"
  if (dueDate && dueDate < today) return "overdue"
  return status === "overdue" ? (balance > 0 ? "overdue" : "paid") : status
}

export function summarize(invoices: StatementInvoice[]): StudentStatement["totals"] {
  const live = invoices.filter((i) => i.status !== "cancelled" && i.status !== "draft")
  const sum = (f: (i: StatementInvoice) => number) => Math.round(live.reduce((t, i) => t + f(i), 0) * 100) / 100
  return {
    billed: sum((i) => i.amount),
    discounts: sum((i) => i.discount),
    paid: sum((i) => i.paid),
    balance: sum((i) => i.balance),
    overdue: sum((i) => (i.status === "overdue" ? i.balance : 0)),
    openInvoices: live.filter((i) => i.balance > 0).length,
  }
}

export async function getStudentStatement(
  studentUserId: string,
  createSessionClient: () => Promise<SupabaseClient> = createClient,
): Promise<StatementResult> {
  try {
    const supabase = await createSessionClient()
    const [invRes, payRes, recRes, discRes] = await Promise.all([
      supabase
        .from("invoices")
        .select(
          "id, invoice_number, description, amount, gross_amount, discount_amount, amount_paid, balance, due_date, status, created_at, fee_structures ( fee_type, academic_years ( name ), semesters ( name ) )",
        )
        .eq("student_id", studentUserId)
        .order("created_at", { ascending: false }),
      supabase
        .from("payments")
        .select("id, payment_reference, invoice_id, amount, payment_method, status, completed_at, created_at, notes, void_reason, invoices ( invoice_number )")
        .eq("student_id", studentUserId)
        .order("created_at", { ascending: false }),
      supabase.from("receipts").select("id, receipt_number, payment_id").eq("student_id", studentUserId),
      supabase
        .from("student_discounts")
        .select("id, kind, value, fee_type, reason, status, created_at, revoked_at, revoke_reason")
        .eq("student_id", studentUserId)
        .order("created_at", { ascending: false }),
    ])
    if (invRes.error || payRes.error) {
      return { ok: false, message: "Finance records could not be loaded." }
    }

    const today = eatToday()
    const invoices: StatementInvoice[] = ((invRes.data ?? []) as Row[]).map((row) => {
      const fee = one(row.fee_structures)
      const amount = n(row.amount)
      const discount = n(row.discount_amount)
      const balance = n(row.balance)
      const dueDate = row.due_date ? s(row.due_date) : null
      return {
        id: s(row.id),
        number: s(row.invoice_number),
        description: s(row.description),
        feeType: s(fee?.fee_type) || "other",
        period: [s(one(fee?.academic_years)?.name), s(one(fee?.semesters)?.name)].filter(Boolean).join(" · "),
        gross: row.gross_amount == null ? amount : n(row.gross_amount),
        discount,
        amount,
        paid: n(row.amount_paid),
        balance,
        dueDate,
        status: effectiveInvoiceStatus(s(row.status), balance, dueDate, today),
        createdAt: s(row.created_at),
      }
    })

    const receiptByPayment = new Map(((recRes.data ?? []) as Row[]).map((r) => [s(r.payment_id), r]))
    const payments: StatementPayment[] = ((payRes.data ?? []) as Row[]).map((row) => {
      const receipt = receiptByPayment.get(s(row.id))
      return {
        id: s(row.id),
        reference: s(row.payment_reference),
        invoiceId: s(row.invoice_id),
        invoiceNumber: s(one(row.invoices)?.invoice_number),
        amount: n(row.amount),
        method: s(row.payment_method),
        status: s(row.status),
        recordedAt: s(row.completed_at) || s(row.created_at),
        notes: row.notes ? s(row.notes) : null,
        voidReason: row.void_reason ? s(row.void_reason) : null,
        receiptId: receipt ? s(receipt.id) : null,
        receiptNumber: receipt ? s(receipt.receipt_number) : null,
      }
    })

    const discounts: StatementDiscount[] = ((discRes.data ?? []) as Row[]).map((row) => ({
      id: s(row.id),
      kind: s(row.kind) === "fixed" ? "fixed" : "percent",
      value: n(row.value),
      feeType: row.fee_type ? s(row.fee_type) : null,
      reason: s(row.reason),
      status: s(row.status) === "revoked" ? "revoked" : "active",
      createdAt: s(row.created_at),
      revokedAt: row.revoked_at ? s(row.revoked_at) : null,
      revokeReason: row.revoke_reason ? s(row.revoke_reason) : null,
    }))

    return { ok: true, statement: { invoices, payments, discounts, totals: summarize(invoices) } }
  } catch {
    return { ok: false, message: "Finance records could not be loaded." }
  }
}
