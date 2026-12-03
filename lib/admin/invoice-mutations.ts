/**
 * Server-only admin invoices create/update (session client + RLS).
 * Never import from Client Components. Never use a privileged admin client here.
 *
 * Financial integrity:
 * - amount_paid / paid|partially_paid status are owned by settle_successful_payment.
 * - balance is a generated column — never written.
 * - Creating an invoice does not create a payment.
 */

import type { SupabaseClient } from "@supabase/supabase-js"

import {
  toDbCurrency,
  toDbManualInvoiceStatus,
} from "@/lib/admin/invoice-shared"
import {
  authorizeAdminCaller,
  type SessionLoader,
} from "@/lib/provisioning/authorize"
import { createClient } from "@/lib/supabase/server"
import { eatTodayYmd } from "@/lib/timezone/somalia"

export type InvoiceMutationCode =
  | "forbidden"
  | "validation"
  | "not_found"
  | "duplicate"
  | "db_error"
  | "privilege"

export type InvoiceMutationResult =
  | { ok: true; message: string; id: string; invoiceNumber?: string }
  | { ok: false; code: InvoiceMutationCode; message: string }

export type InvoiceMutationDeps = {
  loadSession?: SessionLoader
  createSessionClient?: () => Promise<SupabaseClient>
}

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/

function str(formData: FormData, key: string): string {
  const value = formData.get(key)
  return typeof value === "string" ? value : ""
}

function trimOrNull(value: string): string | null {
  const t = value.trim()
  return t.length === 0 ? null : t
}

async function resolveClient(
  deps: InvoiceMutationDeps,
): Promise<SupabaseClient> {
  if (deps.createSessionClient) return deps.createSessionClient()
  return createClient()
}

function mapWriteError(error: {
  code?: string
  message?: string
}): InvoiceMutationResult {
  const pg = error.code ?? ""
  const msg = (error.message ?? "").toLowerCase()
  if (pg === "23505" || msg.includes("duplicate") || msg.includes("unique")) {
    if (
      msg.includes("invoices_enrollment_fee_open_uidx") ||
      (msg.includes("enrollment_id") && msg.includes("fee_structure_id"))
    ) {
      return {
        ok: false,
        code: "duplicate",
        message:
          "An open invoice already exists for this enrollment and fee structure. Cancel it first or choose a different fee.",
      }
    }
    return {
      ok: false,
      code: "duplicate",
      message: "An invoice with this invoice number already exists. Please retry.",
    }
  }
  if (
    msg.includes("does not match enrollment") ||
    (msg.includes("enrollment") && msg.includes("not found"))
  ) {
    return {
      ok: false,
      code: "validation",
      message:
        "Student and enrollment do not match. Select a valid enrollment for the student.",
    }
  }
  if (pg === "23514" || msg.includes("check constraint") || msg.includes("amount")) {
    return {
      ok: false,
      code: "validation",
      message:
        "Invoice amounts or status are inconsistent with payment rules. Amount must be greater than zero; paid balances follow settlement.",
    }
  }
  if (pg === "23503" || msg.includes("foreign key") || msg.includes("violates")) {
    return {
      ok: false,
      code: "validation",
      message: "Selected student, enrollment, or fee structure is invalid.",
    }
  }
  if (
    pg === "42501" ||
    msg.includes("permission denied") ||
    msg.includes("privilege")
  ) {
    return {
      ok: false,
      code: "privilege",
      message:
        "Invoice writes are not granted for this environment yet. Apply the invoices admin RLS and grants migration, then retry.",
    }
  }
  return {
    ok: false,
    code: "db_error",
    message: "The invoice could not be saved. Please try again.",
  }
}

function validateDueDate(raw: string): string | null | undefined {
  const t = raw.trim()
  if (!t) return null
  if (!DATE_RE.test(t)) return undefined
  const d = new Date(`${t}T00:00:00Z`)
  if (Number.isNaN(d.getTime())) return undefined
  if (d.toISOString().slice(0, 10) !== t) return undefined
  return t
}

function parseAmount(raw: string): number | null {
  const amount = Number.parseFloat(raw.trim())
  if (!raw.trim() || !Number.isFinite(amount) || amount <= 0) return null
  const decimalPart = raw.includes(".") ? raw.split(".")[1] ?? "" : ""
  if (decimalPart.length > 2) return null
  return amount
}

async function generateInvoiceNumber(
  supabase: SupabaseClient,
): Promise<string> {
  const year = eatTodayYmd().year
  const prefix = `INV-${year}-`
  const { data } = await supabase
    .from("invoices")
    .select("invoice_number")
    .like("invoice_number", `${prefix}%`)
    .order("invoice_number", { ascending: false })
    .limit(50)

  let maxSeq = 0
  for (const row of data ?? []) {
    const num = String((row as { invoice_number?: string }).invoice_number ?? "")
    const suffix = num.slice(prefix.length)
    const parsed = Number.parseInt(suffix, 10)
    if (Number.isFinite(parsed) && parsed > maxSeq) maxSeq = parsed
  }

  // Fallback uniqueness if list is empty or races: append short random.
  const next = String(maxSeq + 1).padStart(3, "0")
  return `${prefix}${next}`
}

type CreateFields =
  | {
      ok: true
      fields: {
        enrollmentId: string
        studentUserId: string
        feeStructureId: string | null
        description: string
        amount: number
        currency: "USD"
        dueDate: string | null
        status: "draft" | "unpaid"
      }
    }
  | { ok: false; result: InvoiceMutationResult }

async function resolveCreateFields(
  supabase: SupabaseClient,
  formData: FormData,
): Promise<CreateFields> {
  const enrollmentId = str(formData, "enrollmentId").trim()
  const feeStructureId = trimOrNull(str(formData, "feeStructureId"))
  const description = str(formData, "description").trim()
  const amountRaw = str(formData, "amount").trim()
  const currency = toDbCurrency(str(formData, "currency") || "USD")
  const dueDate = validateDueDate(str(formData, "dueDate"))
  const statusRaw = str(formData, "status") || "Unpaid"
  const status =
    toDbManualInvoiceStatus(statusRaw) === "draft" ? "draft" : "unpaid"

  if (!enrollmentId) {
    return {
      ok: false,
      result: {
        ok: false,
        code: "validation",
        message: "Enrollment is required.",
      },
    }
  }
  if (!description) {
    return {
      ok: false,
      result: {
        ok: false,
        code: "validation",
        message: "Description is required.",
      },
    }
  }
  if (description.length > 500) {
    return {
      ok: false,
      result: {
        ok: false,
        code: "validation",
        message: "Description must be 500 characters or fewer.",
      },
    }
  }
  const amount = parseAmount(amountRaw)
  if (amount == null) {
    return {
      ok: false,
      result: {
        ok: false,
        code: "validation",
        message: "Amount must be a number greater than zero (max 2 decimal places).",
      },
    }
  }
  if (!currency) {
    return {
      ok: false,
      result: {
        ok: false,
        code: "validation",
        message: "Currency must be USD.",
      },
    }
  }
  if (dueDate === undefined) {
    return {
      ok: false,
      result: {
        ok: false,
        code: "validation",
        message: "Due date must be a valid date (YYYY-MM-DD).",
      },
    }
  }

  const { data: enrollment, error: enrollmentError } = await supabase
    .from("enrollments")
    .select("id, student_id, status")
    .eq("id", enrollmentId)
    .maybeSingle()

  if (enrollmentError) {
    return { ok: false, result: mapWriteError(enrollmentError) }
  }
  if (!enrollment) {
    return {
      ok: false,
      result: {
        ok: false,
        code: "validation",
        message: "Selected enrollment was not found.",
      },
    }
  }

  const studentUserId = String(
    (enrollment as { student_id?: string }).student_id ?? "",
  )
  if (!studentUserId) {
    return {
      ok: false,
      result: {
        ok: false,
        code: "validation",
        message: "Enrollment is missing a student.",
      },
    }
  }

  if (feeStructureId) {
    const { data: fee, error: feeError } = await supabase
      .from("fee_structures")
      .select("id, amount, currency, status")
      .eq("id", feeStructureId)
      .maybeSingle()

    if (feeError) {
      return { ok: false, result: mapWriteError(feeError) }
    }
    if (!fee) {
      return {
        ok: false,
        result: {
          ok: false,
          code: "validation",
          message: "Selected fee structure was not found.",
        },
      }
    }
    if (String((fee as { status?: string }).status) === "archived") {
      return {
        ok: false,
        result: {
          ok: false,
          code: "validation",
          message: "Archived fee structures cannot be used for new invoices.",
        },
      }
    }
    const feeCurrency = String((fee as { currency?: string }).currency ?? "USD")
    if (feeCurrency.toUpperCase() !== currency) {
      return {
        ok: false,
        result: {
          ok: false,
          code: "validation",
          message: "Invoice currency must match the fee structure currency.",
        },
      }
    }

    // Soft duplicate check (hard uniqueness is invoices_enrollment_fee_open_uidx).
    const { data: openInvoice, error: openError } = await supabase
      .from("invoices")
      .select("id, invoice_number")
      .eq("enrollment_id", enrollmentId)
      .eq("fee_structure_id", feeStructureId)
      .neq("status", "cancelled")
      .limit(1)
      .maybeSingle()

    if (openError) {
      return { ok: false, result: mapWriteError(openError) }
    }
    if (openInvoice) {
      return {
        ok: false,
        result: {
          ok: false,
          code: "duplicate",
          message: `An open invoice (${String((openInvoice as { invoice_number?: string }).invoice_number ?? "existing")}) already exists for this enrollment and fee structure.`,
        },
      }
    }
  }

  return {
    ok: true,
    fields: {
      enrollmentId,
      studentUserId,
      feeStructureId,
      description,
      amount,
      currency,
      dueDate,
      status,
    },
  }
}

export async function runCreateInvoice(
  formData: FormData,
  deps: InvoiceMutationDeps = {},
): Promise<InvoiceMutationResult> {
  const authz = await authorizeAdminCaller(deps.loadSession, { section: "finance", level: "manage" })
  if (!authz.ok) {
    return { ok: false, code: "forbidden", message: authz.message }
  }

  try {
    const supabase = await resolveClient(deps)
    const resolved = await resolveCreateFields(supabase, formData)
    if (!resolved.ok) return resolved.result

    let invoiceNumber = await generateInvoiceNumber(supabase)
    let lastError: { code?: string; message?: string } | null = null

    for (let attempt = 0; attempt < 3; attempt++) {
      if (attempt > 0) {
        invoiceNumber = `${invoiceNumber}-${Math.floor(Math.random() * 90 + 10)}`
      }

      const { data, error } = await supabase
        .from("invoices")
        .insert({
          invoice_number: invoiceNumber,
          student_id: resolved.fields.studentUserId,
          enrollment_id: resolved.fields.enrollmentId,
          fee_structure_id: resolved.fields.feeStructureId,
          description: resolved.fields.description,
          amount: resolved.fields.amount,
          currency: resolved.fields.currency,
          due_date: resolved.fields.dueDate,
          status: resolved.fields.status,
        })
        .select("id, invoice_number")
        .maybeSingle()

      if (!error && data?.id) {
        return {
          ok: true,
          id: data.id as string,
          invoiceNumber: String(
            (data as { invoice_number?: string }).invoice_number ?? invoiceNumber,
          ),
          message: "Invoice created successfully.",
        }
      }

      lastError = error
      const msg = (error?.message ?? "").toLowerCase()
      if (error?.code !== "23505" && !msg.includes("unique")) {
        return mapWriteError(error ?? {})
      }
    }

    return mapWriteError(lastError ?? { message: "duplicate" })
  } catch {
    return {
      ok: false,
      code: "db_error",
      message: "The invoice could not be saved.",
    }
  }
}

export async function runUpdateInvoice(
  formData: FormData,
  deps: InvoiceMutationDeps = {},
): Promise<InvoiceMutationResult> {
  const authz = await authorizeAdminCaller(deps.loadSession, { section: "finance", level: "manage" })
  if (!authz.ok) {
    return { ok: false, code: "forbidden", message: authz.message }
  }

  const id = str(formData, "id").trim()
  if (!id) {
    return {
      ok: false,
      code: "validation",
      message: "Invoice id is required.",
    }
  }

  const description = str(formData, "description").trim()
  const dueDate = validateDueDate(str(formData, "dueDate"))
  const feeStructureIdRaw = str(formData, "feeStructureId")
  const feeStructureId =
    feeStructureIdRaw.trim() === ""
      ? null
      : feeStructureIdRaw.trim()

  if (!description) {
    return {
      ok: false,
      code: "validation",
      message: "Description is required.",
    }
  }
  if (description.length > 500) {
    return {
      ok: false,
      code: "validation",
      message: "Description must be 500 characters or fewer.",
    }
  }
  if (dueDate === undefined) {
    return {
      ok: false,
      code: "validation",
      message: "Due date must be a valid date (YYYY-MM-DD).",
    }
  }

  try {
    const supabase = await resolveClient(deps)
    const { data: existing, error: lookupError } = await supabase
      .from("invoices")
      .select("id, status")
      .eq("id", id)
      .maybeSingle()

    if (lookupError) return mapWriteError(lookupError)
    if (!existing) {
      return { ok: false, code: "not_found", message: "Invoice not found." }
    }

    const existingStatus = String(
      (existing as { status?: string }).status ?? "",
    )
    if (existingStatus === "cancelled") {
      return {
        ok: false,
        code: "validation",
        message: "Cancelled invoices cannot be edited.",
      }
    }

    if (feeStructureId) {
      const { data: fee, error: feeError } = await supabase
        .from("fee_structures")
        .select("id")
        .eq("id", feeStructureId)
        .maybeSingle()
      if (feeError) return mapWriteError(feeError)
      if (!fee) {
        return {
          ok: false,
          code: "validation",
          message: "Selected fee structure was not found.",
        }
      }
    }

    // Status / amount_paid are not updated here — settlement owns paid states;
    // cancel/overdue use runSetInvoiceStatus.
    const { error, count } = await supabase
      .from("invoices")
      .update(
        {
          description,
          due_date: dueDate,
          fee_structure_id: feeStructureId,
        },
        { count: "exact" },
      )
      .eq("id", id)

    if (error) return mapWriteError(error)
    if (count === 0) {
      return { ok: false, code: "not_found", message: "Invoice not found." }
    }

    return {
      ok: true,
      id,
      message: "Invoice updated successfully.",
    }
  } catch {
    return {
      ok: false,
      code: "db_error",
      message: "The invoice could not be saved.",
    }
  }
}

export async function runSetInvoiceStatus(
  formData: FormData,
  deps: InvoiceMutationDeps = {},
): Promise<InvoiceMutationResult> {
  const authz = await authorizeAdminCaller(deps.loadSession, { section: "finance", level: "manage" })
  if (!authz.ok) {
    return { ok: false, code: "forbidden", message: authz.message }
  }

  const id = str(formData, "id").trim()
  const status = toDbManualInvoiceStatus(str(formData, "status"))
  if (!id) {
    return {
      ok: false,
      code: "validation",
      message: "Invoice id is required.",
    }
  }
  if (!status) {
    return {
      ok: false,
      code: "validation",
      message:
        "Status must be Draft, Unpaid, Overdue, or Cancelled. Paid balances are set by settlement.",
    }
  }

  try {
    const supabase = await resolveClient(deps)
    const { data: existing, error: lookupError } = await supabase
      .from("invoices")
      .select("id, amount_paid")
      .eq("id", id)
      .maybeSingle()

    if (lookupError) return mapWriteError(lookupError)
    if (!existing) {
      return { ok: false, code: "not_found", message: "Invoice not found." }
    }

    const amountPaid = Number(
      (existing as { amount_paid?: number | string }).amount_paid ?? 0,
    )
    if (status === "unpaid" && amountPaid > 0) {
      return {
        ok: false,
        code: "validation",
        message:
          "Cannot set status to Unpaid while amount paid is greater than zero.",
      }
    }

    const { error, count } = await supabase
      .from("invoices")
      .update({ status }, { count: "exact" })
      .eq("id", id)

    if (error) return mapWriteError(error)
    if (count === 0) {
      return { ok: false, code: "not_found", message: "Invoice not found." }
    }

    return {
      ok: true,
      id,
      message: `Invoice marked as ${status.replace(/_/g, " ")}.`,
    }
  } catch {
    return {
      ok: false,
      code: "db_error",
      message: "The invoice status could not be updated.",
    }
  }
}
