/**
 * Server-only Live Classes reads (session client + RLS).
 * Never import from Client Components. Never fall back to mock schedule data.
 */

import { cache } from "react"

import {
  durationMinutes,
  formatLiveClassDate,
  formatLiveClassTimeRange,
  mapAttendanceStatusLabel,
  mapLiveClassStatusLabel,
} from "@/lib/live-classes/format"
import { createClient } from "@/lib/supabase/server"
import {
  PPC_TIMEZONE_LABEL,
  toEatDateTimeLocalValue,
} from "@/lib/timezone/somalia"
import type {
  AttendanceDbStatus,
  LiveClassAttendanceRow,
  LiveClassDbStatus,
  LiveClassDetail,
  LiveClassListItem,
  LiveClassOfferingOption,
  StudentScheduleEvent,
} from "@/types/live-class-live"

function firstObj<T>(value: T | T[] | null | undefined): T | null {
  if (!value) return null
  return Array.isArray(value) ? (value[0] ?? null) : value
}

function asRecord(value: unknown): Record<string, unknown> | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null
  return value as Record<string, unknown>
}

function courseFromOffering(offering: Record<string, unknown> | null): {
  code: string
  name: string
} {
  const course = asRecord(firstObj(offering?.courses))
  return {
    code: course?.code ? String(course.code) : "—",
    name: course?.title ? String(course.title) : "Course",
  }
}

async function countEnrolledStudents(
  offeringIds: string[],
): Promise<Map<string, number>> {
  const map = new Map<string, number>()
  if (offeringIds.length === 0) return map
  const supabase = await createClient()
  const { data, error } = await supabase
    .from("course_enrollments")
    .select("course_offering_id")
    .in("course_offering_id", offeringIds)
    .in("status", ["enrolled", "completed"])
  if (error || !data) return map
  for (const row of data) {
    const id = String(row.course_offering_id)
    map.set(id, (map.get(id) ?? 0) + 1)
  }
  return map
}

function mapListItem(
  row: Record<string, unknown>,
  studentCount: number,
): LiveClassListItem {
  const offering = asRecord(firstObj(row.course_offerings))
  const course = courseFromOffering(offering)
  const status = String(row.status ?? "scheduled") as LiveClassDbStatus
  const scheduledDate = String(row.scheduled_date ?? "")
  const startTime = String(row.start_time ?? "")
  const endTime = row.end_time == null ? null : String(row.end_time)
  return {
    id: String(row.id),
    title: String(row.title ?? ""),
    courseOfferingId: String(row.course_offering_id),
    courseCode: course.code,
    courseName: course.name,
    instructorId: String(row.instructor_id),
    scheduledDate,
    scheduledDateLabel: formatLiveClassDate(scheduledDate),
    startTime,
    endTime,
    timeLabel: formatLiveClassTimeRange(startTime, endTime),
    durationMinutes: durationMinutes(startTime, endTime),
    meetUrl: row.meet_url == null ? null : String(row.meet_url),
    status,
    statusLabel: mapLiveClassStatusLabel(status),
    studentCount,
  }
}

export const listInstructorOfferingOptions = cache(
  async (): Promise<LiveClassOfferingOption[]> => {
    try {
      const supabase = await createClient()
      const { data, error } = await supabase
        .from("course_offerings")
        .select("id, status, courses ( code, title )")
        .in("status", ["planned", "active"])
        .order("created_at", { ascending: false })
      if (error || !data) return []
      return data
        .map((row) => {
          const course = courseFromOffering(row as Record<string, unknown>)
          return {
            id: String(row.id),
            courseCode: course.code,
            label: `${course.code} — ${course.name}`,
          }
        })
        .filter((o) => o.courseCode !== "—")
    } catch {
      return []
    }
  },
)

export const listInstructorLiveClasses = cache(
  async (): Promise<
    | { ok: true; items: LiveClassListItem[] }
    | { ok: false; message: string }
  > => {
    try {
      const supabase = await createClient()
      const { data, error } = await supabase
        .from("live_classes")
        .select(
          `
          id, title, course_offering_id, instructor_id, scheduled_date,
          start_time, end_time, meet_url, status, created_at, updated_at,
          course_offerings ( id, courses ( code, title ) )
        `,
        )
        .order("scheduled_date", { ascending: true })
        .order("start_time", { ascending: true })

      if (error) {
        return {
          ok: false,
          message:
            "Live classes could not be loaded. Confirm you are signed in as an instructor.",
        }
      }

      const rows = (data ?? []) as Record<string, unknown>[]
      const offeringIds = [
        ...new Set(rows.map((r) => String(r.course_offering_id))),
      ]
      const enrolled = await countEnrolledStudents(offeringIds)
      return {
        ok: true,
        items: rows.map((row) =>
          mapListItem(row, enrolled.get(String(row.course_offering_id)) ?? 0),
        ),
      }
    } catch {
      return { ok: false, message: "Live classes could not be loaded." }
    }
  },
)

export const getInstructorLiveClassDetail = cache(
  async (
    liveClassId: string,
  ): Promise<
    | {
        ok: true
        liveClass: LiveClassDetail
        roster: LiveClassAttendanceRow[]
      }
    | { ok: false; notFound: true }
    | { ok: false; message: string }
  > => {
    try {
      const supabase = await createClient()
      const { data, error } = await supabase
        .from("live_classes")
        .select(
          `
          id, title, course_offering_id, instructor_id, scheduled_date,
          start_time, end_time, meet_url, status, created_at, updated_at,
          course_offerings ( id, courses ( code, title ) )
        `,
        )
        .eq("id", liveClassId)
        .maybeSingle()

      if (error) {
        return { ok: false, message: "Live class could not be loaded." }
      }
      if (!data) return { ok: false, notFound: true }

      const row = data as Record<string, unknown>
      const offeringId = String(row.course_offering_id)
      const enrolled = await countEnrolledStudents([offeringId])
      const base = mapListItem(row, enrolled.get(offeringId) ?? 0)
      const liveClass: LiveClassDetail = {
        ...base,
        createdAt: String(row.created_at ?? ""),
        updatedAt: String(row.updated_at ?? ""),
      }
      const roster = await loadAttendanceRoster(liveClassId, offeringId)
      return { ok: true, liveClass, roster }
    } catch {
      return { ok: false, message: "Live class could not be loaded." }
    }
  },
)

async function loadAttendanceRoster(
  liveClassId: string,
  offeringId: string,
): Promise<LiveClassAttendanceRow[]> {
  const supabase = await createClient()
  const { data: enrollments } = await supabase
    .from("course_enrollments")
    .select(
      `
      id, status,
      enrollments (
        student_id,
        student_profiles (
          student_number,
          profiles ( full_name )
        )
      )
    `,
    )
    .eq("course_offering_id", offeringId)
    .in("status", ["enrolled", "completed"])

  const { data: attendance } = await supabase
    .from("attendance_records")
    .select("id, student_id, status")
    .eq("live_class_id", liveClassId)

  const byStudent = new Map<string, Record<string, unknown>>()
  for (const row of attendance ?? []) {
    byStudent.set(String(row.student_id), row as Record<string, unknown>)
  }

  const roster: LiveClassAttendanceRow[] = []
  for (const enrollment of enrollments ?? []) {
    const enr = asRecord(
      firstObj((enrollment as Record<string, unknown>).enrollments),
    )
    const studentId = enr?.student_id ? String(enr.student_id) : ""
    if (!studentId) continue
    const sp = asRecord(firstObj(enr?.student_profiles))
    const profile = asRecord(firstObj(sp?.profiles))
    const record = byStudent.get(studentId)
    const status = (record
      ? String(record.status)
      : "pending") as AttendanceDbStatus | "pending"
    roster.push({
      studentUserId: studentId,
      studentName: profile?.full_name ? String(profile.full_name) : "Student",
      studentNumber: sp?.student_number ? String(sp.student_number) : null,
      attendanceId: record ? String(record.id) : null,
      status,
      statusLabel: mapAttendanceStatusLabel(status),
    })
  }

  roster.sort((a, b) => a.studentName.localeCompare(b.studentName))
  return roster
}

export const listStudentScheduleEvents = cache(
  async (): Promise<
    | { ok: true; events: StudentScheduleEvent[] }
    | { ok: false; message: string }
  > => {
    try {
      const supabase = await createClient()
      const events: StudentScheduleEvent[] = []

      const { data: classes, error: classError } = await supabase
        .from("live_classes")
        .select(
          `
          id, title, scheduled_date, start_time, end_time, meet_url, status,
          course_offerings ( id, courses ( code, title ) )
        `,
        )
        .in("status", ["scheduled", "live", "completed"])
        .order("scheduled_date", { ascending: true })

      if (classError) {
        return { ok: false, message: "Schedule could not be loaded." }
      }

      for (const row of classes ?? []) {
        const offering = asRecord(
          firstObj((row as Record<string, unknown>).course_offerings),
        )
        const course = courseFromOffering(offering)
        const date = String(row.scheduled_date ?? "")
        const day = Number(date.slice(8, 10)) || 1
        const status = String(row.status) as LiveClassDbStatus
        const endTime = row.end_time == null ? null : String(row.end_time)
        events.push({
          id: `live:${row.id}`,
          title: String(row.title ?? "Live class"),
          date,
          day,
          timeLabel: formatLiveClassTimeRange(String(row.start_time ?? ""), endTime),
          type: "Live Class",
          label: `${course.code} — ${course.name}`,
          accent: "blue",
          action: row.meet_url ? "Join class" : "View details",
          href: null,
          meetUrl: row.meet_url == null ? null : String(row.meet_url),
          statusLabel: mapLiveClassStatusLabel(status),
        })
      }

      const { data: assignments } = await supabase
        .from("assignments")
        .select(
          `
          id, title, due_date, status,
          course_offerings ( id, courses ( code, title ) )
        `,
        )
        .eq("status", "published")
        .not("due_date", "is", null)

      for (const row of assignments ?? []) {
        const due = row.due_date ? String(row.due_date) : null
        if (!due) continue
        const date = due.slice(0, 10)
        const day = Number(date.slice(8, 10)) || 1
        const offering = asRecord(
          firstObj((row as Record<string, unknown>).course_offerings),
        )
        const course = courseFromOffering(offering)
        const timeLabel = (() => {
          const local = toEatDateTimeLocalValue(due)
          if (!local) return "Due"
          const time = local.slice(11, 16)
          return time ? `Due by ${time} ${PPC_TIMEZONE_LABEL}` : "Due"
        })()
        events.push({
          id: `asg:${row.id}`,
          title: String(row.title ?? "Assignment"),
          date,
          day,
          timeLabel,
          type: "Assignment",
          label: `${course.code} — ${course.name}`,
          accent: "orange",
          action: "Open assignment",
          href: `/student/assignments/${row.id}`,
          meetUrl: null,
          statusLabel: "Published",
        })
      }

      events.sort((a, b) => a.date.localeCompare(b.date) || a.timeLabel.localeCompare(b.timeLabel))
      return { ok: true, events }
    } catch {
      return { ok: false, message: "Schedule could not be loaded." }
    }
  },
)
