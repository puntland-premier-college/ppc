/**
 * Client-safe fee structure helpers and types (no next/headers).
 */

import type { CurrencyCode, FeeStructureStatus } from "@/types"

export type FeeFormOptions = {
  programs: Array<{
    id: string
    code: string
    name: string
    type: string
  }>
}

export const EMPTY_FEE_FORM_OPTIONS: FeeFormOptions = { programs: [] }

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
