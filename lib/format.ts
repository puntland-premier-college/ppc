import { formatMonthYearLabel } from '@/lib/timezone/somalia'

export function getInitials(name: string) {
  return name
    .split(' ')
    .map((part) => part[0])
    .join('')
}

/** Turns a status label such as "In Progress" into its CSS modifier, "in-progress". */
export function toStatusClass(status: string) {
  return status.toLowerCase().replace(/\s+/g, '-')
}

const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December']
const WEEKDAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday']

/**
 * Parses mock-data dates written as "29 Sep 2026" as calendar components.
 * Uses UTC day arithmetic only to keep weekday math stable — not for display TZ.
 */
function parseShortDate(value: string) {
  const [day, month, year] = value.split(' ')
  const monthIndex = MONTHS.findIndex((name) => name.startsWith(month))
  if (!day || monthIndex < 0 || !year) return null
  return new Date(Date.UTC(Number(year), monthIndex, Number(day)))
}

/** "29 Sep 2026" → "Tuesday, 29 September 2026" */
export function formatLongDate(value: string) {
  const date = parseShortDate(value)
  if (!date) return value
  return `${WEEKDAYS[date.getUTCDay()]}, ${date.getUTCDate()} ${MONTHS[date.getUTCMonth()]} ${date.getUTCFullYear()}`
}

/**
 * Date → "September 2026".
 * Expects a Date built from calendar Y/M/D components (e.g. eatTodayLocalDate),
 * not an absolute timestamptz meant for Africa/Mogadishu display.
 */
export function formatMonthYear(date: Date) {
  return formatMonthYearLabel(date)
}

/**
 * "1988-03-14" → "14 March 1988".
 * Date-only: no timezone conversion (DOB / admission dates).
 */
export function formatDayMonthYear(isoDate: string) {
  const [year, month, day] = isoDate.split('-').map(Number)
  if (!year || !month || !day) return isoDate
  return `${day} ${MONTHS[month - 1]} ${year}`
}

/**
 * "29 Sep 2026" → "2026-09-29", for date input default values.
 * Built from calendar parts — does not use browser-local toISOString day.
 */
export function toIsoDate(value: string) {
  const date = parseShortDate(value)
  if (!date) return ''
  const year = date.getUTCFullYear()
  const month = String(date.getUTCMonth() + 1).padStart(2, '0')
  const day = String(date.getUTCDate()).padStart(2, '0')
  return `${year}-${month}-${day}`
}

/** Formats a USD amount for finance UI, e.g. 100 → "$100.00". */
export function formatMoney(amount: number, currency = 'USD') {
  const value = amount.toFixed(2)
  return currency === 'USD' ? `$${value}` : `${value} ${currency}`
}
