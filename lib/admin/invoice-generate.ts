/**
 * Server-only admin invoice generation preview + confirm.
 * Preview uses authenticated reads. Confirm prefers admin_generate_invoices RPC
 * (migration 20261016170000) for atomic, concurrent-safe inserts.
 */

import type { SupabaseClient } from "@supabase/supabase-js"

import type {
  InvoiceGenerationCandidate,
  InvoiceGenerationPreview,
  InvoiceGenerationResult,
  InvoiceGenerationSkipped,
} from "@/lib/admin/invoice-shared"
import {
  authorizeAdminCaller,
  type SessionLoader,
} from "@/lib/provisioning/authorize"
import { createClient } from "@/lib/supabase/server"
import type { CurrencyCode } from "@/types"

export type InvoiceGenerateDeps = {
  loadSession?: SessionLoader
  createSessionClient?: () => Promise<SupabaseClient>
}

export type InvoicePreviewResult =
  | { ok: true; preview: InvoiceGenerationPreview }
  | {
      ok: false
      code: "forbidden" | "validation" | "not_found" | "db_error" | "privilege"
      message: string
    }

export type InvoiceGenerateActionResult =
  | { ok: true; result: InvoiceGenerationResult }
  | {
      ok: false
      code:
        | "forbidden"
        | "validation"
        | "not_found"
        | "db_error"
        | "privilege"
        | "migration_required"
      message: string
    }

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/
const MAX_BATCH = 500

function str(formData: FormData, key: string): string {
  const value = formData.get(key)
  return typeof value === "string" ? value : ""
}

function parseUuidList(raw: string): string[] {
  if (!raw.trim()) return []
  return Array.from(
    new Set(
      raw
        .split(",")
        .map((part) => part.trim())
        .filter(Boolean),
    ),
  )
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

async function resolveClient(
  deps: InvoiceGenerateDeps,
): Promise<SupabaseClient> {
  if (deps.createSessionClient) return deps.createSessionClient()
  return createClient()
}

function firstObj<T>(value: T | T[] | null | undefined): T | null {
  if (Array.isArray(value)) return value[0] ?? null
  return value ?? null
}

function num(value: unknown): number {
  const n = typeof value === "number" ? value : Number.parseFloat(String(value ?? "0"))
  return Number.isFinite(n) ? n : 0
}

function mapCurrency(value: unknown): CurrencyCode {
  return String(value ?? "USD").toUpperCase() === "USD" ? "USD" : "USD"
}

type FeeRow = {
  id: string
  name: string
  program_id: string
  amount: number
  currency: CurrencyCode
  status: string
  description?: string | null
}

async function loadActiveFee(
  supabase: SupabaseClient,
  feeStructureId: string,
): Promise<
  | { ok: true; fee: FeeRow }
  | { ok: false; code: "not_found" | "validation" | "db_error" | "privilege"; message: string }
> {
  const { data, error } = await supabase
    .from("fee_structures")
    .select("id, name, program_id, amount, currency, status, description")
    .eq("id", feeStructureId)
    .maybeSingle()

  if (error) {
    const msg = (error.message ?? "").toLowerCase()
    if (msg.includes("permission") || msg.includes("privilege") || error.code === "42501") {
      return {
        ok: false,
        code: "privilege",
        message:
          "Fee structures could not be read. Confirm fee_structures grants and admin access.",
      }
    }
    return { ok: false, code: "db_error", message: "Fee structure could not be loaded." }
  }
  if (!data) {
    return { ok: false, code: "not_found", message: "Selected fee structure was not found." }
  }
  if (String((data as { status?: string }).status) !== "active") {
    return {
      ok: false,
      code: "validation",
      message: "Only active fee structures can be used for automatic generation.",
    }
  }
  const amount = num((data as { amount?: unknown }).amount)
  if (amount <= 0) {
    return {
      ok: false,
      code: "validation",
      message: "Fee structure amount must be greater than zero.",
    }
  }

  return {
    ok: true,
    fee: {
      id: String((data as { id?: string }).id),
      name: String((data as { name?: string }).name ?? ""),
      program_id: String((data as { program_id?: string }).program_id),
      amount,
      currency: mapCurrency((data as { currency?: unknown }).currency),
      status: String((data as { status?: string }).status),
      description: (data as { description?: string | null }).description,
    },
  }
}

export async function runPreviewInvoiceGeneration(
  formData: FormData,
  deps: InvoiceGenerateDeps = {},
): Promise<InvoicePreviewResult> {
  const authz = await authorizeAdminCaller(deps.loadSession, { section: "finance", level: "manage" })
  if (!authz.ok) {
    return { ok: false, code: "forbidden", message: authz.message }
  }

  const feeStructureId = str(formData, "feeStructureId").trim()
  const academicYearId = str(formData, "academicYearId").trim()
  const semesterId = str(formData, "semesterId").trim()
  const enrollmentIds = parseUuidList(str(formData, "enrollmentIds"))
  const dueDate = validateDueDate(str(formData, "dueDate"))
  const descriptionOverride = str(formData, "description").trim()

  if (!feeStructureId) {
    return { ok: false, code: "validation", message: "Fee structure is required." }
  }
  if (dueDate === undefined) {
    return {
      ok: false,
      code: "validation",
      message: "Due date must be a valid date (YYYY-MM-DD).",
    }
  }
  if (descriptionOverride.length > 500) {
    return {
      ok: false,
      code: "validation",
      message: "Description must be 500 characters or fewer.",
    }
  }
  if (enrollmentIds.length > MAX_BATCH) {
    return {
      ok: false,
      code: "validation",
      message: `Select at most ${MAX_BATCH} enrollments per generation run.`,
    }
  }

  try {
    const supabase = await resolveClient(deps)
    const feeResult = await loadActiveFee(supabase, feeStructureId)
    if (!feeResult.ok) return feeResult

    const fee = feeResult.fee
    const description = descriptionOverride || fee.name

    let query = supabase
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
            full_name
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
      .eq("program_id", fee.program_id)

    if (academicYearId) query = query.eq("academic_year_id", academicYearId)
    if (semesterId) query = query.eq("semester_id", semesterId)
    if (enrollmentIds.length > 0) query = query.in("id", enrollmentIds)

    const { data: enrollmentRows, error: enrollmentError } = await query

    if (enrollmentError) {
      return {
        ok: false,
        code: "privilege",
        message:
          "Enrollments could not be loaded for generation preview. Confirm admin access.",
      }
    }

    const rows = enrollmentRows ?? []
    if (rows.length > MAX_BATCH) {
      return {
        ok: false,
        code: "validation",
        message: `Generation is limited to ${MAX_BATCH} enrollments. Narrow filters and retry.`,
      }
    }

    const enrollmentIdList = rows.map((row) => String((row as { id?: string }).id ?? "")).filter(Boolean)

    const existingByEnrollment = new Set<string>()
    if (enrollmentIdList.length > 0) {
      const { data: existing, error: existingError } = await supabase
        .from("invoices")
        .select("enrollment_id, status")
        .eq("fee_structure_id", fee.id)
        .in("enrollment_id", enrollmentIdList)
        .neq("status", "cancelled")

      if (existingError) {
        return {
          ok: false,
          code: "privilege",
          message:
            "Existing invoices could not be checked. Confirm invoices grants for admins.",
        }
      }
      for (const row of existing ?? []) {
        existingByEnrollment.add(String((row as { enrollment_id?: string }).enrollment_id ?? ""))
      }
    }

    // If specific enrollments were requested but missing from the program query,
    // mark them skipped (wrong program / not found).
    const foundIds = new Set(enrollmentIdList)
    const skipped: InvoiceGenerationSkipped[] = []
    for (const requested of enrollmentIds) {
      if (!foundIds.has(requested)) {
        skipped.push({
          enrollmentId: requested,
          reason: "Enrollment not found",
        })
      }
    }

    const eligible: InvoiceGenerationCandidate[] = []

    for (const row of rows) {
      const enrollmentId = String((row as { id?: string }).id ?? "")
      const status = String((row as { status?: string }).status ?? "")
      const studentUserId = String((row as { student_id?: string }).student_id ?? "")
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
      const program = firstObj(
        (row as { programs?: { code?: string; name?: string } | { code?: string; name?: string }[] })
          .programs,
      )
      const year = firstObj(
        (row as { academic_years?: { name?: string } | { name?: string }[] }).academic_years,
      )
      const semester = firstObj(
        (row as { semesters?: { name?: string } | { name?: string }[] }).semesters,
      )

      const studentNumber = String(studentProfile?.student_number ?? "")
      const studentName = profile?.full_name ?? studentNumber

      if (!studentUserId || !studentProfile) {
        skipped.push({
          enrollmentId,
          reason: "Student missing on enrollment",
        })
        continue
      }
      if (status !== "active") {
        skipped.push({
          enrollmentId,
          studentUserId,
          studentNumber,
          studentName,
          reason: "Enrollment is not active",
        })
        continue
      }
      if (String((row as { program_id?: string }).program_id) !== fee.program_id) {
        skipped.push({
          enrollmentId,
          studentUserId,
          studentNumber,
          studentName,
          reason: "Enrollment program does not match fee structure",
        })
        continue
      }
      if (existingByEnrollment.has(enrollmentId)) {
        skipped.push({
          enrollmentId,
          studentUserId,
          studentNumber,
          studentName,
          reason: "Open invoice already exists for this enrollment and fee structure",
        })
        continue
      }

      eligible.push({
        enrollmentId,
        studentUserId,
        studentNumber,
        studentName,
        programCode: String(program?.code ?? ""),
        programName: String(program?.name ?? ""),
        academicYearName: year?.name ? String(year.name) : "",
        semesterName: semester?.name ? String(semester.name) : "",
        amount: fee.amount,
      })
    }

    eligible.sort((a, b) => a.studentNumber.localeCompare(b.studentNumber))

    const totalAmount = eligible.reduce((sum, item) => sum + item.amount, 0)

    return {
      ok: true,
      preview: {
        feeStructureId: fee.id,
        feeName: fee.name,
        amount: fee.amount,
        currency: fee.currency,
        description,
        dueDate,
        eligibleCount: eligible.length,
        skippedCount: skipped.length,
        totalAmount,
        eligible,
        skipped,
      },
    }
  } catch {
    return { ok: false, code: "db_error", message: "Generation preview failed." }
  }
}

function mapRpcPayload(payload: Record<string, unknown>): InvoiceGenerationResult {
  const createdRaw = Array.isArray(payload.created) ? payload.created : []
  const skippedRaw = Array.isArray(payload.skipped) ? payload.skipped : []
  const createdCount = Number(payload.createdCount ?? createdRaw.length) || 0
  const skippedCount = Number(payload.skippedCount ?? skippedRaw.length) || 0
  const totalAmount = num(payload.totalAmount)
  const totalDiscount = num(payload.totalDiscount)
  const discountNote = totalDiscount > 0 ? ` Scholarships/discounts applied: USD ${totalDiscount.toFixed(2)}.` : ""

  return {
    feeStructureId: String(payload.feeStructureId ?? ""),
    feeName: String(payload.feeName ?? ""),
    amount: num(payload.amount),
    currency: mapCurrency(payload.currency),
    createdCount,
    skippedCount,
    totalAmount,
    totalDiscount,
    created: createdRaw.map((row) => {
      const item = row as Record<string, unknown>
      return {
        id: String(item.id ?? ""),
        invoiceNumber: String(item.invoiceNumber ?? ""),
        enrollmentId: String(item.enrollmentId ?? ""),
        studentUserId: String(item.studentUserId ?? ""),
        studentNumber: String(item.studentNumber ?? ""),
        studentName: String(item.studentName ?? ""),
        amount: num(item.amount),
      }
    }),
    skipped: skippedRaw.map((row) => {
      const item = row as Record<string, unknown>
      return {
        enrollmentId: String(item.enrollmentId ?? ""),
        studentUserId: item.studentUserId
          ? String(item.studentUserId)
          : undefined,
        studentNumber: item.studentNumber
          ? String(item.studentNumber)
          : undefined,
        studentName: item.studentName ? String(item.studentName) : undefined,
        reason: String(item.reason ?? "Skipped"),
      }
    }),
    message:
      createdCount === 0
        ? skippedCount > 0
          ? `No invoices created. ${skippedCount} enrollment(s) skipped (duplicates or ineligible).`
          : "No eligible enrollments to invoice."
        : `Created ${createdCount} invoice(s)${skippedCount ? `, skipped ${skippedCount}` : ""}.${discountNote}`,
  }
}

export async function runGenerateInvoices(
  formData: FormData,
  deps: InvoiceGenerateDeps = {},
): Promise<InvoiceGenerateActionResult> {
  const authz = await authorizeAdminCaller(deps.loadSession, { section: "finance", level: "manage" })
  if (!authz.ok) {
    return { ok: false, code: "forbidden", message: authz.message }
  }

  // Re-run eligibility server-side; never trust a client-submitted total.
  const preview = await runPreviewInvoiceGeneration(formData, deps)
  if (!preview.ok) return preview
  if (preview.preview.eligibleCount === 0) {
    return {
      ok: true,
      result: {
        feeStructureId: preview.preview.feeStructureId,
        feeName: preview.preview.feeName,
        amount: preview.preview.amount,
        currency: preview.preview.currency,
        createdCount: 0,
        skippedCount: preview.preview.skippedCount,
        totalAmount: 0,
        created: [],
        skipped: preview.preview.skipped,
        message: "No eligible enrollments to invoice.",
      },
    }
  }

  const feeStructureId = preview.preview.feeStructureId
  const enrollmentIds = preview.preview.eligible.map((item) => item.enrollmentId)
  const academicYearId = str(formData, "academicYearId").trim() || null
  const semesterId = str(formData, "semesterId").trim() || null
  const dueDate = preview.preview.dueDate
  const description = preview.preview.description

  try {
    const supabase = await resolveClient(deps)
    const { data, error } = await supabase.rpc("admin_generate_invoices", {
      p_fee_structure_id: feeStructureId,
      p_enrollment_ids: enrollmentIds,
      p_academic_year_id: academicYearId,
      p_semester_id: semesterId,
      p_due_date: dueDate,
      p_description: description,
    })

    if (error) {
      const msg = (error.message ?? "").toLowerCase()
      const code = error.code ?? ""
      if (
        code === "42883" ||
        msg.includes("could not find the function") ||
        (msg.includes("admin_generate_invoices") && msg.includes("does not exist"))
      ) {
        return {
          ok: false,
          code: "migration_required",
          message:
            "Bulk invoice generation requires the invoice generation idempotency migration (admin_generate_invoices RPC + unique index). Apply supabase/migrations/20261016170000_invoice_generation_idempotency.sql, then retry.",
        }
      }
      if (code === "42501" || msg.includes("admin access") || msg.includes("authentication")) {
        return { ok: false, code: "forbidden", message: error.message || "Admin access required." }
      }
      if (msg.includes("must be active") || msg.includes("limited to") || msg.includes("required")) {
        return { ok: false, code: "validation", message: error.message || "Generation validation failed." }
      }
      if (msg.includes("permission") || msg.includes("privilege")) {
        return {
          ok: false,
          code: "privilege",
          message:
            "Invoice generation is not fully granted yet. Confirm invoices admin grants and the generation migration.",
        }
      }
      return {
        ok: false,
        code: "db_error",
        message: error.message || "Invoice generation failed.",
      }
    }

    const payload =
      typeof data === "string"
        ? (JSON.parse(data) as Record<string, unknown>)
        : ((data ?? {}) as Record<string, unknown>)

    return { ok: true, result: mapRpcPayload(payload) }
  } catch (error) {
    const message = error instanceof Error ? error.message : "Invoice generation failed."
    if (message.toLowerCase().includes("does not exist")) {
      return {
        ok: false,
        code: "migration_required",
        message:
          "Bulk invoice generation requires the invoice generation idempotency migration. Apply 20261016170000_invoice_generation_idempotency.sql, then retry.",
      }
    }
    return { ok: false, code: "db_error", message }
  }
}
