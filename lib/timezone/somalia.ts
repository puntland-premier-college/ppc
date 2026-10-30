/**
 * PPC canonical timezone — Somalia / East Africa Time.
 * Use Africa/Mogadishu consistently (equivalent to Africa/Nairobi; no DST).
 */

export const PPC_TIMEZONE = "Africa/Mogadishu" as const
export const PPC_TIMEZONE_LABEL = "EAT" as const
/** Fixed offset; Africa/Mogadishu has no daylight saving. */
export const PPC_UTC_OFFSET = "+03:00" as const

const MONTHS_SHORT = [
  "Jan",
  "Feb",
  "Mar",
  "Apr",
  "May",
  "Jun",
  "Jul",
  "Aug",
  "Sep",
  "Oct",
  "Nov",
  "Dec",
] as const

function part(
  parts: Intl.DateTimeFormatPart[],
  type: Intl.DateTimeFormatPartTypes,
): string {
  return parts.find((p) => p.type === type)?.value ?? ""
}

/** Date-only portion of a timestamptz in Africa/Mogadishu (no wall-clock). */
export function formatInstantDateInEat(
  value: string | Date | null | undefined,
): string {
  if (value == null || value === "") return "—"
  const date = value instanceof Date ? value : new Date(value)
  if (Number.isNaN(date.getTime())) return "—"
  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone: PPC_TIMEZONE,
    day: "numeric",
    month: "short",
    year: "numeric",
  }).formatToParts(date)
  const day = part(parts, "day")
  const month = part(parts, "month")
  const year = part(parts, "year")
  return `${day} ${month} ${year}`
}

/**
 * Format a timestamptz / ISO instant in Africa/Mogadishu.
 * Never rely on the browser's local timezone for the result.
 */
export function formatInstantInEat(
  value: string | Date | null | undefined,
  options: {
    includeSeconds?: boolean
    includeTimezoneLabel?: boolean
  } = {},
): string {
  if (value == null || value === "") return "—"
  const date = value instanceof Date ? value : new Date(value)
  if (Number.isNaN(date.getTime())) return "—"

  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone: PPC_TIMEZONE,
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    second: options.includeSeconds ? "2-digit" : undefined,
    hourCycle: "h23",
  }).formatToParts(date)

  const day = part(parts, "day")
  const month = part(parts, "month")
  const year = part(parts, "year")
  const hour = part(parts, "hour")
  const minute = part(parts, "minute")
  const second = part(parts, "second")
  const time =
    options.includeSeconds && second
      ? `${hour}:${minute}:${second}`
      : `${hour}:${minute}`
  const label = options.includeTimezoneLabel === false ? "" : ` ${PPC_TIMEZONE_LABEL}`
  return `${day} ${month} ${year}, ${time}${label}`
}

/**
 * Format a calendar date (YYYY-MM-DD) without timezone conversion.
 * Do not parse as UTC midnight for display — that can shift the day.
 */
export function formatCalendarDate(
  value: string | null | undefined,
): string {
  if (!value) return "—"
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(value.trim())
  if (!match) return value
  const year = Number(match[1])
  const month = Number(match[2])
  const day = Number(match[3])
  if (
    !Number.isFinite(year) ||
    month < 1 ||
    month > 12 ||
    day < 1 ||
    day > 31
  ) {
    return value
  }
  return `${day} ${MONTHS_SHORT[month - 1]} ${year}`
}

/**
 * Format a wall-clock TIME (HH:MM or HH:MM:SS) with an EAT label.
 * Does not apply timezone conversion.
 */
export function formatWallClockTime(
  value: string | null | undefined,
  options: { includeLabel?: boolean } = {},
): string {
  if (!value) return "—"
  const trimmed = value.trim().slice(0, 5)
  if (!/^\d{2}:\d{2}$/.test(trimmed)) return value
  if (options.includeLabel === false) return trimmed
  return `${trimmed} ${PPC_TIMEZONE_LABEL}`
}

/**
 * Format date + wall-clock time for schedules stored as date + time columns.
 */
export function formatEatSchedule(
  date: string | null | undefined,
  time: string | null | undefined,
): string {
  const d = formatCalendarDate(date)
  const t = formatWallClockTime(time)
  if (d === "—" && t === "—") return "—"
  if (d === "—") return t
  if (t === "—") return d
  return `${d} · ${t}`
}

/**
 * Convert a timestamptz ISO string to `<input type="datetime-local">` value
 * expressing Africa/Mogadishu wall-clock time (no trailing Z).
 */
export function toEatDateTimeLocalValue(
  iso: string | null | undefined,
): string {
  if (!iso) return ""
  const date = new Date(iso)
  if (Number.isNaN(date.getTime())) return ""

  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: PPC_TIMEZONE,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).formatToParts(date)

  const y = part(parts, "year")
  const m = part(parts, "month")
  const d = part(parts, "day")
  const h = part(parts, "hour")
  const min = part(parts, "minute")
  if (!y || !m || !d || !h || !min) return ""
  return `${y}-${m}-${d}T${h}:${min}`
}

/**
 * Interpret a datetime-local string as Africa/Mogadishu wall-clock and return UTC ISO.
 * Does not treat the value as the browser's local zone.
 */
export function eatDateTimeLocalToUtcIso(value: string): string | null {
  const trimmed = value.trim()
  if (!trimmed) return null
  const match =
    /^(\d{4}-\d{2}-\d{2})[T ](\d{2}):(\d{2})(?::(\d{2}))?$/.exec(trimmed)
  if (!match) return null
  const [, date, hour, minute, second = "00"] = match
  const h = Number(hour)
  const m = Number(minute)
  const s = Number(second)
  if (h > 23 || m > 59 || s > 59) return null
  const withOffset = `${date}T${hour}:${minute}:${String(s).padStart(2, "0")}${PPC_UTC_OFFSET}`
  const parsed = new Date(withOffset)
  if (Number.isNaN(parsed.getTime())) return null
  return parsed.toISOString()
}

/**
 * Current calendar Y/M/D in Africa/Mogadishu (for "today" UI, not browser local).
 */
export function eatTodayYmd(now: Date = new Date()): {
  year: number
  month: number
  day: number
} {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: PPC_TIMEZONE,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(now)
  return {
    year: Number(part(parts, "year")),
    month: Number(part(parts, "month")),
    day: Number(part(parts, "day")),
  }
}

/** Local Date at midnight for today's EAT calendar day (for month grids). */
export function eatTodayLocalDate(now: Date = new Date()): Date {
  const { year, month, day } = eatTodayYmd(now)
  return new Date(year, month - 1, day)
}

/** YYYY-MM-DD for "today in Somalia" defaults (not UTC calendar day). */
export function eatTodayIsoDate(now: Date = new Date()): string {
  const { year, month, day } = eatTodayYmd(now)
  return `${year}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`
}

/**
 * Parse YYYY-MM-DD into a local Date at that calendar day (no UTC midnight).
 * Suitable for month grids comparing year/month/day components.
 */
export function parseCalendarDateLocal(
  value: string | null | undefined,
): Date | null {
  if (!value) return null
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(value.trim())
  if (!match) return null
  const year = Number(match[1])
  const month = Number(match[2])
  const day = Number(match[3])
  if (
    !Number.isFinite(year) ||
    month < 1 ||
    month > 12 ||
    day < 1 ||
    day > 31
  ) {
    return null
  }
  return new Date(year, month - 1, day)
}

/** Month + year label from a calendar Date built from Y/M/D components. */
export function formatMonthYearLabel(date: Date): string {
  const months = [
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
  return `${months[date.getMonth()]} ${date.getFullYear()}`
}

/** Greeting period from the Africa/Mogadishu clock (not browser local). */
export function eatGreetingPeriod(
  now: Date = new Date(),
): "morning" | "afternoon" | "evening" {
  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone: PPC_TIMEZONE,
    hour: "2-digit",
    hourCycle: "h23",
  }).formatToParts(now)
  const hour = Number(part(parts, "hour"))
  if (hour < 12) return "morning"
  if (hour < 17) return "afternoon"
  return "evening"
}

/** Long greeting date in Africa/Mogadishu, e.g. "Friday, 30 October 2026". */
export function formatEatGreetingDate(now: Date = new Date()): string {
  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone: PPC_TIMEZONE,
    weekday: "long",
    day: "numeric",
    month: "long",
    year: "numeric",
  }).formatToParts(now)
  const weekday = part(parts, "weekday")
  const day = part(parts, "day")
  const month = part(parts, "month")
  const year = part(parts, "year")
  return `${weekday}, ${day} ${month} ${year}`
}

/** YYYY-MM-DD for date inputs from a calendar date string (no conversion). */
export function toDateInputValue(value: string | null | undefined): string {
  if (!value) return ""
  return value.slice(0, 10)
}

/** HH:MM for time inputs from a wall-clock TIME string. */
export function toTimeInputValue(value: string | null | undefined): string {
  if (!value) return ""
  return value.slice(0, 5)
}
