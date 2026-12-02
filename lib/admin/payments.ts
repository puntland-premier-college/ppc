/**
 * Server-only admin payments reads.
 * Never import from Client Components.
 */

import { createClient } from "@/lib/supabase/server"
import {
  EMPTY_PAYMENT_FORM_OPTIONS,
  formatPaymentDate,
  mapPaymentRow,
  num,
  type PaymentFormOptions,
} from "@/lib/admin/payment-shared"
import type { Payment } from "@/types"

export type { PaymentFormOptions }
export { EMPTY_PAYMENT_FORM_OPTIONS, formatPaymentDate, mapPaymentRow }

export type AdminPaymentsLoadResult =
  | { ok: true; payments: Payment[] }
  | { ok: false; message: string }

export type AdminPaymentLoadResult =
  | { ok: true; payment: Payment }
  | { ok: false; notFound: true }
  | { ok: false; message: string }

export type AdminPaymentFormOptionsResult =
  | { ok: true; options: PaymentFormOptions }
  | { ok: false; message: string }

const PAYMENT_SELECT = `
  id,
  payment_reference,
  invoice_id,
  student_id,
  amount,
  currency,
  payment_method,
  provider,
  status,
  initiated_at,
  completed_at,
  settled_at,
  failure_reason,
  created_at,
  notes,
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
  )
`

function firstObj<T>(value: T | T[] | null | undefined): T | null {
  if (Array.isArray(value)) return value[0] ?? null
  return value ?? null
}

function mapJoinedPayment(row: Record<string, unknown>): Payment | null {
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

  return mapPaymentRow(row, {
    studentNumber: studentProfile?.student_number
      ? String(studentProfile.student_number)
      : undefined,
    studentName: profile?.full_name ? String(profile.full_name) : undefined,
    invoiceNumber: invoice?.invoice_number
      ? String(invoice.invoice_number)
      : undefined,
  })
}

export async function listAdminPayments(): Promise<AdminPaymentsLoadResult> {
  try {
    const supabase = await createClient()
    const { data, error } = await supabase
      .from("payments")
      .select(PAYMENT_SELECT)
      .order("initiated_at", { ascending: false })

    if (error) {
      return {
        ok: false,
        message:
          "Payments could not be loaded. Confirm payments grants are applied and you are signed in as an admin.",
      }
    }

    const payments = (data ?? [])
      .map((row) => mapJoinedPayment(row as Record<string, unknown>))
      .filter((row): row is Payment => row !== null)

    return { ok: true, payments }
  } catch {
    return { ok: false, message: "Payments could not be loaded." }
  }
}

export async function getAdminPaymentById(
  paymentId: string,
): Promise<AdminPaymentLoadResult> {
  const id = paymentId.trim()
  if (!id) return { ok: false, notFound: true }

  try {
    const supabase = await createClient()
    const { data, error } = await supabase
      .from("payments")
      .select(PAYMENT_SELECT)
      .eq("id", id)
      .maybeSingle()

    if (error) {
      return { ok: false, message: "Payment could not be loaded." }
    }
    if (!data) return { ok: false, notFound: true }

    const payment = mapJoinedPayment(data as Record<string, unknown>)
    if (!payment) return { ok: false, notFound: true }
    return { ok: true, payment }
  } catch {
    return { ok: false, message: "Payment could not be loaded." }
  }
}

/** Payable invoices for the record-payment form (balance > 0, eligible status). */
export async function loadPaymentFormOptions(): Promise<AdminPaymentFormOptionsResult> {
  try {
    const supabase = await createClient()
    const { data, error } = await supabase
      .from("invoices")
      .select(
        `
        id,
        invoice_number,
        student_id,
        description,
        amount,
        amount_paid,
        balance,
        currency,
        status,
        student_profiles!inner (
          user_id,
          student_number,
          profiles!inner (
            full_name
          )
        )
      `,
      )
      .in("status", ["unpaid", "partially_paid", "overdue"])
      .order("created_at", { ascending: false })

    if (error) {
      return {
        ok: false,
        message: "Payable invoices could not be loaded for payment recording.",
      }
    }

    const invoices: PaymentFormOptions["invoices"] = []
    for (const row of data ?? []) {
      const balance = num((row as { balance?: unknown }).balance)
      if (balance <= 0) continue
      const studentProfile = firstObj(
        (row as { student_profiles?: unknown }).student_profiles as
          | {
              user_id?: string
              student_number?: string
              profiles?: { full_name?: string } | { full_name?: string }[]
            }
          | {
              user_id?: string
              student_number?: string
              profiles?: { full_name?: string } | { full_name?: string }[]
            }[]
          | null,
      )
      const profile = firstObj(studentProfile?.profiles)
      invoices.push({
        id: String((row as { id?: string }).id ?? ""),
        invoiceNumber: String(
          (row as { invoice_number?: string }).invoice_number ?? "",
        ),
        studentUserId: String(
          studentProfile?.user_id ?? (row as { student_id?: string }).student_id ?? "",
        ),
        studentNumber: String(studentProfile?.student_number ?? ""),
        studentName: profile?.full_name
          ? String(profile.full_name)
          : String(studentProfile?.student_number ?? ""),
        amount: num((row as { amount?: unknown }).amount),
        amountPaid: num((row as { amount_paid?: unknown }).amount_paid),
        balance,
        currency: "USD",
        status: String((row as { status?: string }).status ?? ""),
        description: String((row as { description?: string }).description ?? ""),
      })
    }

    return { ok: true, options: { invoices } }
  } catch {
    return {
      ok: false,
      message: "Payable invoices could not be loaded for payment recording.",
    }
  }
}
