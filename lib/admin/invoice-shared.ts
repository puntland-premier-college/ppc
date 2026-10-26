/**
 * Client-safe invoice helpers and types (no next/headers).
 */

import type { CurrencyCode, InvoiceStatus } from "@/types"

export type InvoiceFormEnrollmentOption = {
  id: string
  studentUserId: string
  studentNumber: string
  studentName: string
  studentEmail: string
  programId: string
  programCode: string
  programName: string
  academicYearId: string
  academicYearName: string
  semesterId: string
  semesterName: string
  status: string
}

export type InvoiceFormFeeOption = {
  id: string
  name: string
  programId: string
  programCode: string
  programName: string
  amount: number
  currency: CurrencyCode
  status: string
  description?: string
}

export type InvoiceFormOptions = {
  enrollments: InvoiceFormEnrollmentOption[]
  feeStructures: InvoiceFormFeeOption[]
}

export const EMPTY_INVOICE_FORM_OPTIONS: InvoiceFormOptions = {
  enrollments: [],
  feeStructures: [],
}

/** Preview / generate billing context: enrollment + fee structure (no invented period). */
export type InvoiceGenerationSkipReason =
  | "Enrollment is not active"
  | "Enrollment program does not match fee structure"
  | "Student missing on enrollment"
  | "Open invoice already exists for this enrollment and fee structure"
  | "Enrollment not found"
  | "Skipped due to concurrent duplicate protection"

export type InvoiceGenerationCandidate = {
  enrollmentId: string
  studentUserId: string
  studentNumber: string
  studentName: string
  programCode: string
  programName: string
  academicYearName: string
  semesterName: string
  amount: number
}

export type InvoiceGenerationSkipped = {
  enrollmentId: string
  studentUserId?: string
  studentNumber?: string
  studentName?: string
  reason: string
}

export type InvoiceGenerationPreview = {
  feeStructureId: string
  feeName: string
  amount: number
  currency: CurrencyCode
  description: string
  dueDate: string | null
  eligibleCount: number
  skippedCount: number
  totalAmount: number
  eligible: InvoiceGenerationCandidate[]
  skipped: InvoiceGenerationSkipped[]
}

export type InvoiceGenerationCreated = {
  id: string
  invoiceNumber: string
  enrollmentId: string
  studentUserId: string
  studentNumber: string
  studentName: string
  amount: number
}

export type InvoiceGenerationResult = {
  feeStructureId: string
  feeName: string
  amount: number
  currency: CurrencyCode
  createdCount: number
  skippedCount: number
  totalAmount: number
  created: InvoiceGenerationCreated[]
  skipped: InvoiceGenerationSkipped[]
  message: string
}

export function mapInvoiceStatus(db: string): InvoiceStatus {
  switch (db) {
    case "draft":
      return "Draft"
    case "partially_paid":
      return "Partially Paid"
    case "paid":
      return "Paid"
    case "overdue":
      return "Overdue"
    case "cancelled":
      return "Cancelled"
    case "unpaid":
    default:
      return "Unpaid"
  }
}

export function toDbInvoiceStatus(
  ui: string,
):
  | "draft"
  | "unpaid"
  | "partially_paid"
  | "paid"
  | "overdue"
  | "cancelled"
  | null {
  const n = ui.trim().toLowerCase().replace(/\s+/g, "_")
  if (n === "draft") return "draft"
  if (n === "unpaid" || n === "pending") return "unpaid"
  if (n === "partially_paid") return "partially_paid"
  if (n === "paid") return "paid"
  if (n === "overdue") return "overdue"
  if (n === "cancelled") return "cancelled"
  return null
}

/** Statuses an admin may set manually (never paid/partially_paid — settlement owns those). */
export function toDbManualInvoiceStatus(
  ui: string,
): "draft" | "unpaid" | "overdue" | "cancelled" | null {
  const status = toDbInvoiceStatus(ui)
  if (
    status === "draft" ||
    status === "unpaid" ||
    status === "overdue" ||
    status === "cancelled"
  ) {
    return status
  }
  return null
}

export function toDbCurrency(ui: string): CurrencyCode | null {
  const n = ui.trim().toUpperCase()
  if (n === "USD") return "USD"
  return null
}

export function formatInvoiceDate(value: string | null | undefined): string {
  if (!value) return "—"
  const iso = value.slice(0, 10)
  const d = new Date(`${iso}T00:00:00Z`)
  if (Number.isNaN(d.getTime())) return iso
  return d.toLocaleDateString("en-GB", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    timeZone: "UTC",
  })
}
