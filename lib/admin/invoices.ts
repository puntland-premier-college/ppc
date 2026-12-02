/**
 * Server-only admin invoices reads.
 * Call only after requirePortal("admin") / verified admin session.
 * Never import from Client Components.
 *
 * public.invoices:
 *   balance is generated (amount - amount_paid).
 *   amount_paid is updated by settle_successful_payment — not by this module.
 */

import { createClient } from "@/lib/supabase/server"
import {
  EMPTY_INVOICE_FORM_OPTIONS,
  formatInvoiceDate,
  mapInvoiceStatus,
  type InvoiceFormOptions,
} from "@/lib/admin/invoice-shared"
import { mapPaymentRow } from "@/lib/admin/payment-shared"
import type { CurrencyCode, Invoice, Payment } from "@/types"

export type { InvoiceFormOptions }
export {
  EMPTY_INVOICE_FORM_OPTIONS,
  formatInvoiceDate,
  mapInvoiceStatus,
}

export type AdminInvoicesLoadResult =
  | { ok: true; invoices: Invoice[] }
  | { ok: false; message: string }

export type AdminInvoiceLoadResult =
  | {
      ok: true
      invoice: Invoice
      payments: Payment[]
      paymentsError?: string
    }
  | { ok: false; notFound: true }
  | { ok: false; message: string }

export type AdminInvoiceFormOptionsResult =
  | { ok: true; options: InvoiceFormOptions }
  | { ok: false; message: string }

const INVOICE_SELECT = `
  id,
  invoice_number,
  student_id,
  enrollment_id,
  fee_structure_id,
  description,
  amount,
  amount_paid,
  balance,
  gross_amount,
  discount_amount,
  currency,
  due_date,
  status,
  created_at,
  updated_at,
  student_profiles!inner (
    user_id,
    student_number,
    profiles!inner (
      full_name,
      email
    )
  ),
  enrollments!inner (
    id,
    program_id,
    academic_year_id,
    semester_id,
    programs!inner (
      id,
      code,
      name
    ),
    academic_years (
      id,
      name
    ),
    semesters (
      id,
      name
    )
  ),
  fee_structures (
    id,
    name,
    amount,
    currency
  )
`

function firstObj<T>(value: T | T[] | null | undefined): T | null {
  if (Array.isArray(value)) return value[0] ?? null
  return value ?? null
}

function mapCurrency(value: unknown): CurrencyCode {
  return String(value ?? "USD").toUpperCase() === "USD" ? "USD" : "USD"
}

function num(value: unknown): number {
  const n = typeof value === "number" ? value : Number.parseFloat(String(value ?? "0"))
  return Number.isFinite(n) ? n : 0
}

export function mapInvoiceRow(row: Record<string, unknown>): Invoice | null {
  const id = String(row.id ?? "").trim()
  if (!id) return null

  const studentProfile = firstObj(
    row.student_profiles as
      | {
          user_id?: string
          student_number?: string
          profiles?:
            | { full_name?: string; email?: string | null }
            | { full_name?: string; email?: string | null }[]
            | null
        }
      | {
          user_id?: string
          student_number?: string
          profiles?:
            | { full_name?: string; email?: string | null }
            | { full_name?: string; email?: string | null }[]
            | null
        }[]
      | null,
  )
  const profile = firstObj(studentProfile?.profiles)
  const enrollment = firstObj(
    row.enrollments as Record<string, unknown> | Record<string, unknown>[] | null,
  )
  const program = firstObj(
    enrollment?.programs as
      | { id?: string; code?: string; name?: string }
      | { id?: string; code?: string; name?: string }[]
      | null,
  )
  const year = firstObj(
    enrollment?.academic_years as
      | { id?: string; name?: string }
      | { id?: string; name?: string }[]
      | null,
  )
  const semester = firstObj(
    enrollment?.semesters as
      | { id?: string; name?: string }
      | { id?: string; name?: string }[]
      | null,
  )
  const fee = firstObj(
    row.fee_structures as
      | { id?: string; name?: string }
      | { id?: string; name?: string }[]
      | null,
  )

  const amount = num(row.amount)
  const amountPaid = num(row.amount_paid)
  const balance =
    row.balance == null ? Math.max(0, amount - amountPaid) : num(row.balance)
  const invoiceNumber = String(row.invoice_number ?? "").trim() || id
  const createdAt = row.created_at ? String(row.created_at) : undefined
  const dueRaw = row.due_date ? String(row.due_date).slice(0, 10) : ""

  return {
    id,
    invoiceNumber,
    studentId: String(studentProfile?.student_number ?? ""),
    studentUserId: String(studentProfile?.user_id ?? row.student_id ?? ""),
    studentName: profile?.full_name ?? String(studentProfile?.student_number ?? ""),
    studentEmail: profile?.email ?? "",
    enrollmentId: String(row.enrollment_id ?? enrollment?.id ?? ""),
    feeStructureId: row.fee_structure_id
      ? String(row.fee_structure_id)
      : fee?.id
        ? String(fee.id)
        : "",
    feeStructureName: fee?.name ? String(fee.name) : undefined,
    programId: String(program?.code ?? ""),
    programUuid: String(program?.id ?? enrollment?.program_id ?? ""),
    programName: String(program?.name ?? ""),
    academicYearId: String(
      enrollment?.academic_year_id ?? year?.id ?? "",
    ),
    academicYearName: year?.name ? String(year.name) : undefined,
    semesterId: String(enrollment?.semester_id ?? semester?.id ?? ""),
    semesterName: semester?.name ? String(semester.name) : undefined,
    description: String(row.description ?? "").trim(),
    invoiceDate: formatInvoiceDate(createdAt),
    dueDate: dueRaw ? formatInvoiceDate(dueRaw) : "—",
    dueDateIso: dueRaw || undefined,
    amount,
    amountPaid,
    balance,
    currency: mapCurrency(row.currency),
    status: mapInvoiceStatus(String(row.status ?? "unpaid")),
    createdAt,
    updatedAt: row.updated_at ? String(row.updated_at) : undefined,
    subtotal: row.gross_amount == null ? amount : num(row.gross_amount),
    discount: num(row.discount_amount),
    total: amount,
  }
}

export async function listAdminInvoices(): Promise<AdminInvoicesLoadResult> {
  try {
    const supabase = await createClient()
    // Mark unpaid invoices past their due date as overdue (admin-only RPC; ignore failure).
    await supabase.rpc("refresh_overdue_invoices").then(() => undefined, () => undefined)
    const { data, error } = await supabase
      .from("invoices")
      .select(INVOICE_SELECT)
      .order("created_at", { ascending: false })

    if (error) {
      return {
        ok: false,
        message:
          "Invoices could not be loaded. Confirm invoices grants are applied and you are signed in as an admin.",
      }
    }

    const invoices = (data ?? [])
      .map((row) => mapInvoiceRow(row as Record<string, unknown>))
      .filter((row): row is Invoice => row !== null)

    return { ok: true, invoices }
  } catch {
    return { ok: false, message: "Invoices could not be loaded." }
  }
}

export async function getAdminInvoiceById(
  invoiceId: string,
): Promise<AdminInvoiceLoadResult> {
  const id = invoiceId.trim()
  if (!id) return { ok: false, notFound: true }

  try {
    const supabase = await createClient()
    const { data, error } = await supabase
      .from("invoices")
      .select(INVOICE_SELECT)
      .eq("id", id)
      .maybeSingle()

    if (error) {
      return { ok: false, message: "Invoice could not be loaded." }
    }
    if (!data) return { ok: false, notFound: true }

    const invoice = mapInvoiceRow(data as Record<string, unknown>)
    if (!invoice) return { ok: false, notFound: true }

    // Payment history requires payments admin SELECT grants/RLS.
    let payments: Payment[] = []
    let paymentsError: string | undefined
    const paymentsRes = await supabase
      .from("payments")
      .select(
        `
        id,
        payment_reference,
        invoice_id,
        student_id,
        amount,
        currency,
        payment_method,
        status,
        initiated_at,
        completed_at,
        settled_at,
        failure_reason,
        created_at
      `,
      )
      .eq("invoice_id", id)
      .order("initiated_at", { ascending: false })

    if (paymentsRes.error) {
      paymentsError =
        "Payment history could not be loaded. Confirm the payments admin SELECT grants migration is applied and you are signed in as an admin."
    } else {
      payments = (paymentsRes.data ?? [])
        .map((row) => mapPaymentRow(row as Record<string, unknown>))
        .filter((row): row is Payment => row !== null)
    }

    return { ok: true, invoice, payments, paymentsError }
  } catch {
    return { ok: false, message: "Invoice could not be loaded." }
  }
}

export async function loadInvoiceFormOptions(): Promise<AdminInvoiceFormOptionsResult> {
  try {
    const supabase = await createClient()
    const [enrollmentsRes, feesRes] = await Promise.all([
      supabase
        .from("enrollments")
        .select(
          `
          id,
          student_id,
          program_id,
          academic_year_id,
          semester_id,
          status,
          student_profiles!inner (
            user_id,
            student_number,
            profiles!inner (
              full_name,
              email
            )
          ),
          programs!inner (
            id,
            code,
            name
          ),
          academic_years (
            id,
            name
          ),
          semesters (
            id,
            name
          )
        `,
        )
        .order("enrollment_date", { ascending: false }),
      supabase
        .from("fee_structures")
        .select(
          `
          id,
          program_id,
          name,
          description,
          amount,
          currency,
          status,
          programs!inner (
            id,
            code,
            name
          )
        `,
        )
        .in("status", ["active", "inactive"])
        .order("name", { ascending: true }),
    ])

    if (enrollmentsRes.error || feesRes.error) {
      return {
        ok: false,
        message:
          "Invoice form options could not be loaded. Confirm enrollments and fee_structures access for admins.",
      }
    }

    const enrollments: InvoiceFormOptions["enrollments"] = []
    for (const row of enrollmentsRes.data ?? []) {
      const studentProfile = firstObj(
        (row as { student_profiles?: unknown }).student_profiles as
          | {
              user_id?: string
              student_number?: string
              profiles?:
                | { full_name?: string; email?: string | null }
                | { full_name?: string; email?: string | null }[]
            }
          | {
              user_id?: string
              student_number?: string
              profiles?:
                | { full_name?: string; email?: string | null }
                | { full_name?: string; email?: string | null }[]
            }[]
          | null,
      )
      const profile = firstObj(studentProfile?.profiles)
      const program = firstObj(
        (row as { programs?: { id?: string; code?: string; name?: string } | { id?: string; code?: string; name?: string }[] })
          .programs,
      )
      const year = firstObj(
        (row as { academic_years?: { id?: string; name?: string } | { id?: string; name?: string }[] })
          .academic_years,
      )
      const semester = firstObj(
        (row as { semesters?: { id?: string; name?: string } | { id?: string; name?: string }[] })
          .semesters,
      )
      if (!studentProfile || !program) continue
      const status = String((row as { status?: string }).status ?? "")
      if (status === "cancelled" || status === "withdrawn") continue

      enrollments.push({
        id: String((row as { id?: string }).id ?? ""),
        studentUserId: String(studentProfile.user_id ?? (row as { student_id?: string }).student_id ?? ""),
        studentNumber: String(studentProfile.student_number ?? ""),
        studentName: profile?.full_name ?? String(studentProfile.student_number ?? ""),
        studentEmail: profile?.email ?? "",
        programId: String(program.id ?? (row as { program_id?: string }).program_id ?? ""),
        programCode: String(program.code ?? ""),
        programName: String(program.name ?? ""),
        academicYearId: String(
          (row as { academic_year_id?: string }).academic_year_id ?? year?.id ?? "",
        ),
        academicYearName: year?.name ? String(year.name) : "",
        semesterId: String(
          (row as { semester_id?: string }).semester_id ?? semester?.id ?? "",
        ),
        semesterName: semester?.name ? String(semester.name) : "",
        status,
      })
    }

    const feeStructures: InvoiceFormOptions["feeStructures"] = []
    for (const row of feesRes.data ?? []) {
      const program = firstObj(
        (row as { programs?: { id?: string; code?: string; name?: string } | { id?: string; code?: string; name?: string }[] })
          .programs,
      )
      if (!program) continue
      feeStructures.push({
        id: String((row as { id?: string }).id ?? ""),
        name: String((row as { name?: string }).name ?? ""),
        programId: String(
          (row as { program_id?: string }).program_id ?? program.id ?? "",
        ),
        programCode: String(program.code ?? ""),
        programName: String(program.name ?? ""),
        amount: num((row as { amount?: unknown }).amount),
        currency: mapCurrency((row as { currency?: unknown }).currency),
        status: String((row as { status?: string }).status ?? ""),
        description: (row as { description?: string | null }).description
          ? String((row as { description?: string }).description)
          : undefined,
      })
    }

    return { ok: true, options: { enrollments, feeStructures } }
  } catch {
    return { ok: false, message: "Invoice form options could not be loaded." }
  }
}
