/**
 * Attendance types and rules shared by server and client (no server imports).
 * The same rules are applied in the database (app_private.attendance_counts).
 */

export const ATTENDANCE_THRESHOLD = 75

export type AttendanceStatus = "present" | "late" | "absent" | "excused"

export const ATTENDANCE_STATUSES: Array<{ value: AttendanceStatus; label: string; short: string; hint: string }> = [
  { value: "present", label: "Present", short: "P", hint: "Attended the class" },
  { value: "late", label: "Late", short: "L", hint: "Came late — counts as attended" },
  { value: "absent", label: "Absent", short: "A", hint: "Did not attend" },
  { value: "excused", label: "Excused", short: "E", hint: "Allowed absence — not counted" },
]

export function statusLabel(status: string | null | undefined): string {
  return ATTENDANCE_STATUSES.find((s) => s.value === status)?.label ?? "Not marked"
}

export type AttendanceCounts = {
  held: number
  present: number
  late: number
  absent: number
  excused: number
  unmarked: number
  /** null when nothing countable yet (no present/late/absent). */
  percent: number | null
}

/** attended = present + late; counted = present + late + absent; excused and unmarked are left out. */
export function attendancePercent(c: Pick<AttendanceCounts, "present" | "late" | "absent">): number | null {
  const counted = c.present + c.late + c.absent
  if (counted <= 0) return null
  return Math.round((1000 * (c.present + c.late)) / counted) / 10
}

export type AttendanceStanding = "good" | "low" | "none"

export function attendanceStanding(percent: number | null): AttendanceStanding {
  if (percent === null) return "none"
  return percent < ATTENDANCE_THRESHOLD ? "low" : "good"
}

export type SessionKind = "class" | "live"

export type ClassSession = {
  id: string
  kind: SessionKind
  date: string
  startTime: string | null
  endTime: string | null
  topic: string | null
  mode: "in_person" | "online"
  location: string | null
  cancelled: boolean
  /** Number of students marked for this session. */
  marked: number
}

export type StudentAttendanceRow = AttendanceCounts & {
  studentId: string
  fullName: string
  studentNumber: string
}

export type RegisterEntry = {
  studentId: string
  fullName: string
  studentNumber: string
  status: AttendanceStatus | null
  note: string | null
}

export function formatSessionTime(start: string | null, end: string | null): string {
  const t = (v: string | null) => (v ? v.slice(0, 5) : "")
  if (!start) return ""
  return end ? `${t(start)}–${t(end)}` : t(start)
}

/** Session date has arrived (YYYY-MM-DD strings compare correctly). */
export function isSessionDue(date: string, today: string): boolean {
  return date <= today
}
