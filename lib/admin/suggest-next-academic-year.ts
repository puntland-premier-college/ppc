/**
 * Suggested defaults for the Create Academic Year form.
 * Values are editable suggestions — not fixed business rules.
 */

export type AcademicCalendarDefaults = {
  /** 1–12, default September */
  startMonth: number
  /** 1–31, default 1 */
  startDay: number
  /** 1–12, default June */
  endMonth: number
  /** 1–31, default 30 */
  endDay: number
}

/** Configurable college calendar defaults (Sep 1 → Jun 30). */
export const DEFAULT_ACADEMIC_CALENDAR: AcademicCalendarDefaults = {
  startMonth: 9,
  startDay: 1,
  endMonth: 6,
  endDay: 30,
}

export type SuggestedAcademicYear = {
  label: string
  startDate: string
  endDate: string
  /** First calendar year of the span (e.g. 2027 for 2027–2028). */
  startYear: number
}

const YEAR_SPAN_RE = /(\d{4})\s*[–\-]\s*(\d{4})/

function pad2(n: number): string {
  return String(n).padStart(2, "0")
}

function isoDate(year: number, month: number, day: number): string {
  return `${year}-${pad2(month)}-${pad2(day)}`
}

/** Parse "2026–2027" / "2026-2027" into the starting calendar year. */
export function parseAcademicYearStartYear(label: string): number | null {
  const match = YEAR_SPAN_RE.exec(label.trim())
  if (!match) return null
  const start = Number(match[1])
  const end = Number(match[2])
  if (!Number.isFinite(start) || !Number.isFinite(end)) return null
  if (end !== start + 1) return null
  return start
}

/**
 * Highest start year found in existing labels, or null when none parse.
 */
export function maxAcademicYearStartYear(labels: readonly string[]): number | null {
  let max: number | null = null
  for (const label of labels) {
    const start = parseAcademicYearStartYear(label)
    if (start == null) continue
    if (max == null || start > max) max = start
  }
  return max
}

/**
 * Suggest the next academic year after existing rows.
 * If none exist, use the in-progress span for `referenceDate` (Sep–Jun calendar).
 */
export function suggestNextAcademicYear(
  existingLabels: readonly string[] = [],
  referenceDate: Date = new Date(),
  calendar: AcademicCalendarDefaults = DEFAULT_ACADEMIC_CALENDAR,
): SuggestedAcademicYear {
  const fromExisting = maxAcademicYearStartYear(existingLabels)
  let startYear: number
  if (fromExisting != null) {
    startYear = fromExisting + 1
  } else {
    const y = referenceDate.getUTCFullYear()
    const m = referenceDate.getUTCMonth() + 1
    // Before September → current span started previous calendar year.
    startYear = m >= calendar.startMonth ? y : y - 1
  }

  const endYear = startYear + 1
  return {
    label: `${startYear}–${endYear}`,
    startDate: isoDate(startYear, calendar.startMonth, calendar.startDay),
    endDate: isoDate(endYear, calendar.endMonth, calendar.endDay),
    startYear,
  }
}
