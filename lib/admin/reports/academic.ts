import { PPC_TIMEZONE } from "@/lib/timezone/somalia"
import type { ProgramTypeCode } from "@/lib/admin/reports/types"

const MONTHS = [
  "January",
  "February",
  "March",
  "April",
  "May",
  "June",
  "July",
  "August",
  "September",
  "October",
  "November",
  "December",
] as const

/**
 * Month key for a PostgreSQL date value.
 * The calendar date is kept as stored. Africa/Mogadishu is not applied,
 * because a date column has no time of day to shift.
 * Timestamp strings are rejected so they are not grouped by a UTC prefix.
 */
export function monthKeyFromDateOnly(value: string): string | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value.trim())
  if (!match) return null
  const month = Number(match[2])
  const day = Number(match[3])
  if (month < 1 || month > 12 || day < 1 || day > 31) return null
  return `${match[1]}-${match[2]}`
}

/**
 * Month key for a timestamptz instant in Africa/Mogadishu.
 * Not used for enrollment_date. Overview dashboard buckets are UTC and are not reused here.
 */
export function monthKeyFromInstant(value: string | Date): string | null {
  const date = value instanceof Date ? value : new Date(value)
  if (Number.isNaN(date.getTime())) return null
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: PPC_TIMEZONE,
    year: "numeric",
    month: "2-digit",
  }).formatToParts(date)
  const year = parts.find((part) => part.type === "year")?.value
  const month = parts.find((part) => part.type === "month")?.value
  if (!year || !month) return null
  return `${year}-${month}`
}

export function monthLabel(key: string): string {
  const match = /^(\d{4})-(\d{2})$/.exec(key)
  if (!match) return key
  const month = Number(match[2])
  if (month < 1 || month > 12) return key
  return `${MONTHS[month - 1]} ${match[1]}`
}

/** Inclusive YYYY-MM keys from date-only bounds. Returns null when the span is too long to list. */
export function monthKeysBetween(
  dateFrom: string,
  dateTo: string,
  maxMonths = 240,
): string[] | null {
  const start = monthKeyFromDateOnly(dateFrom)
  const end = monthKeyFromDateOnly(dateTo)
  if (!start || !end || start > end) return null
  let year = Number(start.slice(0, 4))
  let month = Number(start.slice(5, 7))
  const endYear = Number(end.slice(0, 4))
  const endMonth = Number(end.slice(5, 7))
  const keys: string[] = []
  while (year < endYear || (year === endYear && month <= endMonth)) {
    keys.push(`${year}-${String(month).padStart(2, "0")}`)
    if (keys.length > maxMonths) return null
    month += 1
    if (month === 13) {
      month = 1
      year += 1
    }
  }
  return keys
}

export function programTypeLabel(programType: ProgramTypeCode | "unknown"): string {
  switch (programType) {
    case "bachelor":
      return "Bachelor"
    case "diploma":
      return "Diploma"
    case "short_course":
      return "Short course"
    default:
      return "Unknown"
  }
}

export function programStructureLabel(
  programType: ProgramTypeCode | "unknown",
): "Short course" | "Academic year / semester" | "Unspecified" {
  if (programType === "short_course") return "Short course"
  if (programType === "unknown") return "Unspecified"
  return "Academic year / semester"
}

export const ENROLLMENT_DATE_GROUPING_NOTE =
  "Grouped by the calendar month of enrollment_date, a PostgreSQL date column. The date is not shifted into Africa/Mogadishu. Timestamp fields would use Africa/Mogadishu; this report does not read them."
