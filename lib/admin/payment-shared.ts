/**
 * Client-safe payment helpers and types (no next/headers).
 */

import type {
  CurrencyCode,
  Payment,
  PaymentMethod,
  PaymentProvider,
  PaymentStatus,
} from "@/types"
import {
  formatCalendarDate,
  formatInstantInEat,
} from "@/lib/timezone/somalia"

/** Auto-generated admin manual refs from admin_record_manual_payment. */
export const ADMIN_PAYMENT_REFERENCE_PREFIX = "ADMIN-PAY-"

/**
 * Heuristic only: auto-generated admin manual payment references.
 * Custom admin-entered references cannot be identified after reload with the
 * current schema (confirmationSource is RPC-only, not persisted).
 */
export function isAdminConfirmedPaymentReference(
  reference: string | null | undefined,
): boolean {
  return /^ADMIN-PAY-/i.test(String(reference ?? "").trim())
}

export const ADMIN_CONFIRMED_LABEL = "Admin-confirmed"

/** Provider column label — never imply Waafi API confirmation for ADMIN-PAY- rows. */
export function displayPaymentProvider(
  reference: string | null | undefined,
  provider: PaymentProvider | string,
): string {
  if (isAdminConfirmedPaymentReference(reference)) {
    return "Manual (not provider-confirmed)"
  }
  return String(provider || "Waafi")
}

export type PaymentFormInvoiceOption = {
  id: string
  invoiceNumber: string
  studentUserId: string
  studentNumber: string
  studentName: string
  amount: number
  amountPaid: number
  balance: number
  currency: CurrencyCode
  status: string
  description: string
}

export type PaymentFormOptions = {
  invoices: PaymentFormInvoiceOption[]
}

export const EMPTY_PAYMENT_FORM_OPTIONS: PaymentFormOptions = {
  invoices: [],
}

export function mapPaymentMethod(db: string): PaymentMethod {
  switch (db) {
    case "zaad":
      return "Zaad"
    case "evc_plus":
      return "EVC Plus"
    case "cash":
      return "Cash"
    case "bank_transfer":
      return "Bank transfer"
    case "sahal":
    default:
      return "Sahal"
  }
}

export function toDbPaymentMethod(
  ui: string,
): "sahal" | "zaad" | "evc_plus" | "cash" | "bank_transfer" | null {
  const n = ui.trim().toLowerCase().replace(/\s+/g, "_")
  if (n === "sahal") return "sahal"
  if (n === "zaad") return "zaad"
  if (n === "evc_plus" || n === "evcplus") return "evc_plus"
  if (n === "cash") return "cash"
  if (n === "bank_transfer" || n === "bank") return "bank_transfer"
  return null
}

/** Every method the college accepts, in the order the payment form lists them. */
export const PAYMENT_METHOD_OPTIONS: Array<{ value: string; label: string; hint: string }> = [
  { value: "zaad", label: "Zaad", hint: "Telesom mobile money" },
  { value: "evc_plus", label: "EVC Plus", hint: "Hormuud mobile money" },
  { value: "sahal", label: "Sahal", hint: "Golis mobile money" },
  { value: "cash", label: "Cash", hint: "Paid at the finance office" },
  { value: "bank_transfer", label: "Bank transfer", hint: "Deposit or transfer to the college account" },
]

export function mapPaymentStatus(db: string): PaymentStatus {
  switch (db) {
    case "processing":
      return "Processing"
    case "successful":
      return "Successful"
    case "failed":
      return "Failed"
    case "voided":
      return "Voided"
    case "cancelled":
    case "refunded":
      return "Cancelled"
    case "pending":
    default:
      return "Pending"
  }
}

export function formatPaymentDate(value: string | null | undefined): string {
  if (!value) return "—"
  if (value.includes("T")) {
    return formatInstantInEat(value, { includeTimezoneLabel: true })
  }
  return formatCalendarDate(value)
}

export function mapCurrency(value: unknown): CurrencyCode {
  return String(value ?? "USD").toUpperCase() === "USD" ? "USD" : "USD"
}

export function num(value: unknown): number {
  const n =
    typeof value === "number" ? value : Number.parseFloat(String(value ?? "0"))
  return Number.isFinite(n) ? n : 0
}

export function mapPaymentRow(
  row: Record<string, unknown>,
  extras?: {
    studentNumber?: string
    studentName?: string
    invoiceNumber?: string
  },
): Payment | null {
  const id = String(row.id ?? "").trim()
  if (!id) return null

  const studentUserId = String(row.student_id ?? "")
  const studentNumber = extras?.studentNumber || studentUserId

  return {
    id,
    invoiceId: String(row.invoice_id ?? ""),
    studentId: studentNumber,
    studentUserId,
    studentName: extras?.studentName,
    invoiceNumber: extras?.invoiceNumber,
    amount: num(row.amount),
    currency: mapCurrency(row.currency),
    method: mapPaymentMethod(String(row.payment_method ?? "sahal")),
    provider: String(row.provider ?? "waafi") === "manual" ? "Manual" : "Waafi",
    reference: String(row.payment_reference ?? ""),
    providerTransactionId: "",
    merchantReference: "",
    status: mapPaymentStatus(String(row.status ?? "pending")),
    createdAt: formatPaymentDate(
      row.initiated_at ? String(row.initiated_at) : String(row.created_at ?? ""),
    ),
    completedAt: row.completed_at
      ? formatPaymentDate(String(row.completed_at))
      : "",
    settledAt: row.settled_at
      ? formatPaymentDate(String(row.settled_at))
      : undefined,
    failureReason: row.failure_reason
      ? String(row.failure_reason)
      : undefined,
    notes: row.notes ? String(row.notes) : undefined,
    voidedAt: row.voided_at ? formatPaymentDate(String(row.voided_at)) : undefined,
    voidReason: row.void_reason ? String(row.void_reason) : undefined,
  }
}
