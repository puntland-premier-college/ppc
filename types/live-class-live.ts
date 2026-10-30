/** Live Classes view models (UUID-backed; not mock LIV-* display ids). */

import type { Accent } from "@/types/common"

export type LiveClassDbStatus = "scheduled" | "live" | "completed" | "cancelled"

export type AttendanceDbStatus = "present" | "absent" | "late" | "excused"

export type LiveClassListItem = {
  id: string
  title: string
  courseOfferingId: string
  courseCode: string
  courseName: string
  instructorId: string
  scheduledDate: string
  scheduledDateLabel: string
  startTime: string
  endTime: string | null
  timeLabel: string
  durationMinutes: number | null
  meetUrl: string | null
  status: LiveClassDbStatus
  statusLabel: string
  studentCount: number
}

export type LiveClassDetail = LiveClassListItem & {
  createdAt: string
  updatedAt: string
}

export type LiveClassAttendanceRow = {
  studentUserId: string
  studentName: string
  studentNumber: string | null
  attendanceId: string | null
  status: AttendanceDbStatus | "pending"
  statusLabel: string
}

export type LiveClassOfferingOption = {
  id: string
  label: string
  courseCode: string
}

export type StudentScheduleEvent = {
  id: string
  title: string
  date: string
  day: number
  timeLabel: string
  type: "Live Class" | "Assignment"
  label: string
  accent: Accent
  action: string
  href: string | null
  meetUrl: string | null
  statusLabel: string
}
