/**
 * Suggested defaults for the Create Semester form.
 * Values are editable suggestions — not fixed business rules.
 */

export type SemesterSuggestionInput = {
  name: string
  semesterNumber: number
}

export type SuggestedSemester = {
  name: string
  semesterNumber: number
  startDate: string
  endDate: string
}

const NUMBERED_NAME_RE = /^semester\s+(\d+)\s*$/i

function pad2(n: number): string {
  return String(n).padStart(2, "0")
}

function toUtcDate(iso: string): Date | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso.trim())
  if (!match) return null
  const year = Number(match[1])
  const month = Number(match[2])
  const day = Number(match[3])
  const parsed = new Date(Date.UTC(year, month - 1, day))
  if (
    parsed.getUTCFullYear() !== year ||
    parsed.getUTCMonth() !== month - 1 ||
    parsed.getUTCDate() !== day
  ) {
    return null
  }
  return parsed
}

function formatIso(date: Date): string {
  return `${date.getUTCFullYear()}-${pad2(date.getUTCMonth() + 1)}-${pad2(date.getUTCDate())}`
}

/** Parse "Semester 3" / "semester 3" into a positive integer. */
export function parseNumberedSemesterName(name: string): number | null {
  const match = NUMBERED_NAME_RE.exec(name.trim())
  if (!match) return null
  const n = Number(match[1])
  if (!Number.isInteger(n) || n <= 0) return null
  return n
}

/**
 * Numbers already taken in a year: union of semester_number values and
 * numbers parsed from "Semester N" names (so gaps like 1+3 suggest 2).
 */
export function usedSemesterNumbers(
  existing: readonly SemesterSuggestionInput[],
): Set<number> {
  const used = new Set<number>()
  for (const item of existing) {
    if (Number.isInteger(item.semesterNumber) && item.semesterNumber > 0) {
      used.add(item.semesterNumber)
    }
    const fromName = parseNumberedSemesterName(item.name)
    if (fromName != null) used.add(fromName)
  }
  return used
}

/** Smallest positive integer not present in `used`. */
export function nextSemesterNumber(used: ReadonlySet<number>): number {
  let n = 1
  while (used.has(n)) n += 1
  return n
}

/**
 * Split the academic year span into equal windows and pick the window for
 * `semesterNumber`. Falls back to empty strings when year dates are missing
 * or invalid.
 */
export function suggestSemesterDates(
  yearStartDate: string | null | undefined,
  yearEndDate: string | null | undefined,
  semesterNumber: number,
  existingCount: number,
): { startDate: string; endDate: string } {
  const start = yearStartDate ? toUtcDate(yearStartDate) : null
  const end = yearEndDate ? toUtcDate(yearEndDate) : null
  if (!start || !end || end.getTime() <= start.getTime()) {
    return { startDate: "", endDate: "" }
  }

  const slots = Math.max(semesterNumber, existingCount + 1, 2)
  const index = Math.min(Math.max(semesterNumber, 1), slots) - 1
  const spanMs = end.getTime() - start.getTime()
  const dayMs = 24 * 60 * 60 * 1000

  const windowStart = new Date(start.getTime() + Math.floor((spanMs * index) / slots))
  let windowEnd =
    index === slots - 1
      ? end
      : new Date(start.getTime() + Math.floor((spanMs * (index + 1)) / slots) - dayMs)

  if (windowEnd.getTime() < windowStart.getTime()) {
    windowEnd = new Date(windowStart.getTime())
  }
  if (windowEnd.getTime() > end.getTime()) {
    windowEnd = end
  }

  return {
    startDate: formatIso(windowStart),
    endDate: formatIso(windowEnd),
  }
}

export function suggestNextSemester(
  existingInYear: readonly SemesterSuggestionInput[],
  yearStartDate?: string | null,
  yearEndDate?: string | null,
): SuggestedSemester {
  const used = usedSemesterNumbers(existingInYear)
  const semesterNumber = nextSemesterNumber(used)
  const dates = suggestSemesterDates(
    yearStartDate,
    yearEndDate,
    semesterNumber,
    existingInYear.length,
  )
  return {
    name: `Semester ${semesterNumber}`,
    semesterNumber,
    startDate: dates.startDate,
    endDate: dates.endDate,
  }
}
