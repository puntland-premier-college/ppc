/**
 * Server-only admin receipts reads.
 * Never import from Client Components. Never use service_role client.
 */

import { createClient } from "@/lib/supabase/server"
import { mapReceiptRow, type ReceiptListItem } from "@/lib/admin/receipt-shared"
import type { Receipt } from "@/types"

export type { ReceiptListItem }
export { mapReceiptRow }

export type AdminReceiptsLoadResult =
  | { ok: true; receipts: Receipt[] }
  | { ok: false; message: string }

export type AdminReceiptLoadResult =
  | { ok: true; receipt: Receipt }
  | { ok: false; notFound: true }
  | { ok: false; message: string }

const RECEIPT_SELECT = `
  id,
  receipt_number,
  payment_id,
  invoice_id,
  student_id,
  amount,
  currency,
  issued_at,
  receipt_url,
  created_at,
  voided_at,
  void_reason,
  student_profiles!inner (
    user_id,
    student_number,
    profiles!inner (
      full_name
    )
  ),
  invoices!inner (
    id,
    invoice_number
  ),
  payments!inner (
    id,
    payment_reference,
    payment_method
  )
`

function firstObj<T>(value: T | T[] | null | undefined): T | null {
  if (Array.isArray(value)) return value[0] ?? null
  return value ?? null
}

function mapJoinedReceipt(row: Record<string, unknown>): Receipt | null {
  const studentProfile = firstObj(
    row.student_profiles as
      | {
          user_id?: string
          student_number?: string
          profiles?:
            | { full_name?: string }
            | { full_name?: string }[]
            | null
        }
      | {
          user_id?: string
          student_number?: string
          profiles?:
            | { full_name?: string }
            | { full_name?: string }[]
            | null
        }[]
      | null,
  )
  const profile = firstObj(studentProfile?.profiles)
  const invoice = firstObj(
    row.invoices as
      | { id?: string; invoice_number?: string }
      | { id?: string; invoice_number?: string }[]
      | null,
  )
  const payment = firstObj(
    row.payments as
      | {
          id?: string
          payment_reference?: string
          payment_method?: string
        }
      | {
          id?: string
          payment_reference?: string
          payment_method?: string
        }[]
      | null,
  )

  return mapReceiptRow(row, {
    studentNumber: studentProfile?.student_number
      ? String(studentProfile.student_number)
      : undefined,
    studentName: profile?.full_name ? String(profile.full_name) : undefined,
    invoiceNumber: invoice?.invoice_number
      ? String(invoice.invoice_number)
      : undefined,
    paymentReference: payment?.payment_reference
      ? String(payment.payment_reference)
      : undefined,
    paymentMethod: payment?.payment_method
      ? String(payment.payment_method)
      : undefined,
  })
}

function loadFailureMessage(error: {
  message?: string
  code?: string
}): string {
  const detail = [error.code, error.message].filter(Boolean).join(": ").trim()
  const base =
    "Receipts could not be loaded from Supabase. Confirm the receipts migration is applied and you are signed in as an admin."
  // Never fall back to mock data — surface the failure explicitly.
  return detail ? `${base} (${detail})` : base
}

export async function listAdminReceipts(): Promise<AdminReceiptsLoadResult> {
  try {
    const supabase = await createClient()
    const { data, error } = await supabase
      .from("receipts")
      .select(RECEIPT_SELECT)
      .order("issued_at", { ascending: false })

    if (error) {
      return { ok: false, message: loadFailureMessage(error) }
    }

    const receipts = (data ?? [])
      .map((row) => mapJoinedReceipt(row as Record<string, unknown>))
      .filter((row): row is Receipt => row !== null)

    return { ok: true, receipts }
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Receipts could not be loaded."
    return {
      ok: false,
      message: loadFailureMessage({ message }),
    }
  }
}

export async function getAdminReceiptById(
  receiptId: string,
): Promise<AdminReceiptLoadResult> {
  const id = receiptId.trim()
  if (!id) return { ok: false, notFound: true }

  try {
    const supabase = await createClient()
    const { data, error } = await supabase
      .from("receipts")
      .select(RECEIPT_SELECT)
      .eq("id", id)
      .maybeSingle()

    if (error) {
      return {
        ok: false,
        message: loadFailureMessage(error).replace(
          "Receipts could not be loaded",
          "Receipt could not be loaded",
        ),
      }
    }
    if (!data) return { ok: false, notFound: true }

    const receipt = mapJoinedReceipt(data as Record<string, unknown>)
    if (!receipt) return { ok: false, notFound: true }
    return { ok: true, receipt }
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Receipt could not be loaded."
    return {
      ok: false,
      message: loadFailureMessage({ message }).replace(
        "Receipts could not be loaded",
        "Receipt could not be loaded",
      ),
    }
  }
}
