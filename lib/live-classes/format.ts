import type { AttendanceDbStatus, LiveClassDbStatus } from "@/types/live-class-live"
import {
  formatCalendarDate,
  formatWallClockTime,
} from "@/lib/timezone/somalia"

export function mapLiveClassStatusLabel(status: LiveClassDbStatus): string {
  switch (status) {
    case "scheduled":
      return "Upcoming"
    case "live":
      return "Live"
    case "completed":
      return "Completed"
    case "cancelled":
      return "Cancelled"
    default:
      return status
  }
}

export function mapAttendanceStatusLabel(
  status: AttendanceDbStatus | "pending",
): string {
  switch (status) {
    case "present":
      return "Attended"
    case "absent":
      return "Not attended"
    case "late":
      return "Late"
    case "excused":
      return "Excused"
    case "pending":
      return "Pending"
    default:
      return status
  }
}

export function formatLiveClassDate(isoDate: string | null | undefined): string {
  return formatCalendarDate(isoDate)
}

/** Formats DB `time` wall-clock strings like `10:00:00` → `10:00 EAT`. */
export function formatLiveClassTime(raw: string | null | undefined): string {
  return formatWallClockTime(raw)
}

export function formatLiveClassTimeRange(
  start: string,
  end: string | null,
): string {
  const startLabel = formatLiveClassTime(start)
  if (!end) return startLabel
  return `${startLabel} — ${formatLiveClassTime(end)}`
}

export function durationMinutes(
  start: string,
  end: string | null,
): number | null {
  if (!end) return null
  const parse = (value: string) => {
    const match = /^(\d{1,2}):(\d{2})/.exec(value)
    if (!match) return null
    return Number(match[1]) * 60 + Number(match[2])
  }
  const a = parse(start)
  const b = parse(end)
  if (a == null || b == null || b <= a) return null
  return b - a
}

export function toTimeInputValue(raw: string | null | undefined): string {
  if (!raw) return ""
  const match = /^(\d{2}):(\d{2})/.exec(raw)
  return match ? `${match[1]}:${match[2]}` : ""
}
