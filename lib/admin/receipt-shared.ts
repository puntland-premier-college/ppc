/**
 * Client-safe receipt helpers and types (no next/headers).
 */

import {
  formatPaymentDate,
  isAdminConfirmedPaymentReference,
  mapCurrency,
  mapPaymentMethod,
  num,
} from "@/lib/admin/payment-shared"
import type { CurrencyCode, PaymentMethod, Receipt } from "@/types"

export type ReceiptListItem = Receipt

export function mapReceiptRow(
  row: Record<string, unknown>,
  extras?: {
    studentNumber?: string
    studentName?: string
    invoiceNumber?: string
    paymentReference?: string
    paymentMethod?: string
  },
): Receipt | null {
  const id = String(row.id ?? "").trim()
  if (!id) return null

  const receiptNumber = String(row.receipt_number ?? "").trim() || id
  const paymentReference = String(
    extras?.paymentReference ?? row.payment_reference ?? "",
  ).trim()
  const studentUserId = String(row.student_id ?? "")
  const studentNumber = extras?.studentNumber || studentUserId
  const methodSource = extras?.paymentMethod ?? row.payment_method
  const method: PaymentMethod = methodSource
    ? mapPaymentMethod(String(methodSource))
    : "Sahal"
  const issuedRaw = row.issued_at ? String(row.issued_at) : String(row.created_at ?? "")
  const date = formatPaymentDate(issuedRaw)

  return {
    id,
    receiptNumber,
    paymentId: String(row.payment_id ?? ""),
    invoiceId: String(row.invoice_id ?? ""),
    studentId: studentNumber,
    studentUserId,
    studentName: extras?.studentName,
    invoiceNumber: extras?.invoiceNumber,
    amount: num(row.amount),
    currency: mapCurrency(row.currency) as CurrencyCode,
    method,
    // Never invent DEMO-TXN / provider ids — use payment reference only.
    transactionReference: paymentReference,
    paymentReference,
    date,
    issuedAt: date,
    status: "Paid",
    adminConfirmed: isAdminConfirmedPaymentReference(paymentReference),
    voided: Boolean(row.voided_at),
    voidReason: row.void_reason ? String(row.void_reason) : undefined,
  }
}
