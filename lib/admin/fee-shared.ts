/**
 * Client-safe fee structure helpers and types (no next/headers).
 */

import type { CurrencyCode, FeeStructureStatus, FeeType } from "@/types"

export const FEE_TYPE_OPTIONS: Array<{ value: string; label: FeeType }> = [
  { value: "tuition", label: "Tuition" },
  { value: "registration", label: "Registration" },
  { value: "exam", label: "Exam" },
  { value: "library", label: "Library" },
  { value: "lab", label: "Lab" },
  { value: "graduation", label: "Graduation" },
  { value: "other", label: "Other" },
]

export function mapFeeType(db: string): FeeType {
  return FEE_TYPE_OPTIONS.find((t) => t.value === db)?.label ?? "Other"
}

export function toDbFeeType(ui: string): string | null {
  const n = ui.trim().toLowerCase()
  return FEE_TYPE_OPTIONS.find((t) => t.value === n || t.label.toLowerCase() === n)?.value ?? null
}

export type FeeFormOptions = {
  programs: Array<{
    id: string
    code: string
    name: string
    type: string
  }>
  academicYears: Array<{ id: string; name: string }>
  semesters: Array<{ id: string; name: string; academicYearId: string }>
}

export const EMPTY_FEE_FORM_OPTIONS: FeeFormOptions = { programs: [], academicYears: [], semesters: [] }

export function mapFeeStatus(db: string): FeeStructureStatus {
  switch (db) {
    case "inactive":
      return "Inactive"
    case "archived":
      return "Archived"
    case "active":
    default:
      return "Active"
  }
}

export function toDbFeeStatus(
  ui: string,
): "active" | "inactive" | "archived" | null {
  const n = ui.trim().toLowerCase()
  if (n === "active") return "active"
  if (n === "inactive") return "inactive"
  if (n === "archived") return "archived"
  // Legacy mock label
  if (n === "scheduled") return "inactive"
  return null
}

export function toDbCurrency(ui: string): CurrencyCode | null {
  const n = ui.trim().toUpperCase()
  if (n === "USD") return "USD"
  return null
}
