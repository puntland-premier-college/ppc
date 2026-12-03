/**
 * Attendance reads (session client). Who sees what is decided by RLS and the
 * SECURITY DEFINER RPCs in 20261203120000_class_attendance.sql.
 */

import type { SupabaseClient } from "@supabase/supabase-js"

import {
  ATTENDANCE_THRESHOLD,
  attendancePercent,
  type AttendanceCounts,
  type AttendanceStatus,
  type ClassSession,
  type RegisterEntry,
  type StudentAttendanceRow,
} from "@/lib/attendance/shared"
import { allows } from "@/lib/admin/permissions"
import { getPortalSession } from "@/lib/auth/access"
import { createClient } from "@/lib/supabase/server"

type Row = Record<string, unknown>
type Result<T> = { ok: true; data: T } | { ok: false; message: string }

const s = (v: unknown) => (typeof v === "string" ? v : v == null ? "" : String(v))
const n = (v: unknown) => (typeof v === "number" ? v : Number(v ?? 0) || 0)
const one = (v: unknown): Row | null => (Array.isArray(v) ? ((v[0] as Row) ?? null) : ((v as Row) ?? null))
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

export type OfferingInfo = {
  id: string
  courseCode: string
  courseTitle: string
  placement: string
  status: string
  instructorId: string | null
}

function mapOffering(row: Row): OfferingInfo {
  const course = one(row.courses)
  const semester = one(row.semesters)
  const year = one(semester?.academic_years)
  return {
    id: s(row.id),
    courseCode: s(course?.code),
    courseTitle: s(course?.title),
    placement: [s(year?.name), s(semester?.name)].filter(Boolean).join(" — ") || "—",
    status: s(row.status),
    instructorId: row.instructor_id ? s(row.instructor_id) : null,
  }
}

const OFFERING_SELECT = "id, status, instructor_id, courses ( code, title ), semesters ( name, academic_years ( name ) )"

function mapCounts(row: Row): AttendanceCounts {
  const counts = {
    held: n(row.held),
    present: n(row.present),
    late: n(row.late),
    absent: n(row.absent),
    excused: n(row.excused),
    unmarked: n(row.unmarked),
  }
  return { ...counts, percent: attendancePercent(counts) }
}

function mapSummary(rows: Row[]): StudentAttendanceRow[] {
  return rows.map((r) => ({
    studentId: s(r.student_id),
    fullName: s(r.full_name) || "Student",
    studentNumber: s(r.student_number),
    ...mapCounts(r),
  }))
}

/** Can the signed-in person change sessions/attendance of this offering? */
async function canEditOffering(offering: OfferingInfo): Promise<boolean> {
  const session = await getPortalSession()
  if (!session) return false
  if (session.roles.includes("instructor") && offering.instructorId === session.userId) {
    return offering.status === "planned" || offering.status === "active"
  }
  if (session.roles.includes("admin")) {
    return !session.adminPermissions || allows(session.adminPermissions.courses, "manage")
  }
  return false
}

export type OfferingOverview = OfferingInfo & {
  students: number
  sessionsHeld: number
  averagePercent: number | null
  belowThreshold: number
  unmarked: number
}

function overviewFrom(info: OfferingInfo, summary: StudentAttendanceRow[]): OfferingOverview {
  const withPercent = summary.filter((r) => r.percent !== null)
  return {
    ...info,
    students: summary.length,
    sessionsHeld: summary.reduce((m, r) => Math.max(m, r.held), 0),
    averagePercent: withPercent.length
      ? Math.round((10 * withPercent.reduce((t, r) => t + (r.percent ?? 0), 0)) / withPercent.length) / 10
      : null,
    belowThreshold: withPercent.filter((r) => (r.percent ?? 100) < ATTENDANCE_THRESHOLD).length,
    unmarked: summary.reduce((t, r) => t + r.unmarked, 0),
  }
}

/** Offerings the signed-in instructor teaches, with attendance at a glance. */
export async function listTeachingAttendance(
  createSessionClient: () => Promise<SupabaseClient> = createClient,
): Promise<Result<OfferingOverview[]>> {
  const session = await getPortalSession()
  if (!session) return { ok: false, message: "Sign in again." }
  try {
    const supabase = await createSessionClient()
    const { data, error } = await supabase
      .from("course_offerings")
      .select(OFFERING_SELECT)
      .eq("instructor_id", session.userId)
      .in("status", ["planned", "active", "completed"])
    if (error) return { ok: false, message: "Your courses could not be loaded." }
    const offerings = (data ?? []).map((r) => mapOffering(r as Row))
    const out: OfferingOverview[] = []
    for (const o of offerings) {
      const summary = await supabase.rpc("offering_attendance_summary", { p_offering_id: o.id })
      out.push(overviewFrom(o, summary.error ? [] : mapSummary((summary.data ?? []) as Row[])))
    }
    return { ok: true, data: out.sort((a, b) => a.courseCode.localeCompare(b.courseCode)) }
  } catch {
    return { ok: false, message: "Your courses could not be loaded." }
  }
}

export type OfferingAttendance = {
  offering: OfferingInfo
  sessions: ClassSession[]
  students: StudentAttendanceRow[]
  canEdit: boolean
}

export async function getOfferingAttendance(
  offeringId: string,
  createSessionClient: () => Promise<SupabaseClient> = createClient,
): Promise<Result<OfferingAttendance> | { ok: false; notFound: true; message: string }> {
  if (!UUID.test(offeringId)) return { ok: false, notFound: true, message: "Course not found." }
  try {
    const supabase = await createSessionClient()
    const { data: offeringRow, error } = await supabase.from("course_offerings").select(OFFERING_SELECT).eq("id", offeringId).maybeSingle()
    if (error) return { ok: false, message: "This course could not be loaded." }
    if (!offeringRow) return { ok: false, notFound: true, message: "Course not found." }
    const offering = mapOffering(offeringRow as Row)

    const [classRes, liveRes, summaryRes] = await Promise.all([
      supabase
        .from("class_sessions")
        .select("id, session_date, start_time, end_time, topic, mode, location, status, session_attendance ( count )")
        .eq("course_offering_id", offeringId)
        .order("session_date", { ascending: false })
        .order("start_time", { ascending: false }),
      supabase
        .from("live_classes")
        .select("id, scheduled_date, start_time, end_time, title, status")
        .eq("course_offering_id", offeringId),
      supabase.rpc("offering_attendance_summary", { p_offering_id: offeringId }),
    ])
    if (classRes.error || summaryRes.error) return { ok: false, message: "Attendance could not be loaded." }

    const sessions: ClassSession[] = [
      ...(classRes.data ?? []).map((raw) => {
        const r = raw as Row
        return {
          id: s(r.id),
          kind: "class" as const,
          date: s(r.session_date),
          startTime: r.start_time ? s(r.start_time) : null,
          endTime: r.end_time ? s(r.end_time) : null,
          topic: r.topic ? s(r.topic) : null,
          mode: (s(r.mode) === "online" ? "online" : "in_person") as ClassSession["mode"],
          location: r.location ? s(r.location) : null,
          cancelled: s(r.status) === "cancelled",
          marked: n(one(r.session_attendance)?.count),
        }
      }),
      ...(liveRes.data ?? []).map((raw) => {
        const r = raw as Row
        return {
          id: s(r.id),
          kind: "live" as const,
          date: s(r.scheduled_date),
          startTime: r.start_time ? s(r.start_time) : null,
          endTime: r.end_time ? s(r.end_time) : null,
          topic: r.title ? s(r.title) : null,
          mode: "online" as const,
          location: null,
          cancelled: s(r.status) === "cancelled",
          marked: 0,
        }
      }),
    ].sort((a, b) => (b.date + (b.startTime ?? "")).localeCompare(a.date + (a.startTime ?? "")))

    return {
      ok: true,
      data: {
        offering,
        sessions,
        students: mapSummary((summaryRes.data ?? []) as Row[]),
        canEdit: await canEditOffering(offering),
      },
    }
  } catch {
    return { ok: false, message: "Attendance could not be loaded." }
  }
}

export type SessionRegister = {
  offering: OfferingInfo
  session: ClassSession
  entries: RegisterEntry[]
  canEdit: boolean
}

export async function getSessionRegister(
  sessionId: string,
  createSessionClient: () => Promise<SupabaseClient> = createClient,
): Promise<Result<SessionRegister> | { ok: false; notFound: true; message: string }> {
  if (!UUID.test(sessionId)) return { ok: false, notFound: true, message: "Session not found." }
  try {
    const supabase = await createSessionClient()
    const { data: row, error } = await supabase
      .from("class_sessions")
      .select("id, course_offering_id, session_date, start_time, end_time, topic, mode, location, status")
      .eq("id", sessionId)
      .maybeSingle()
    if (error) return { ok: false, message: "This session could not be loaded." }
    if (!row) return { ok: false, notFound: true, message: "Session not found." }
    const r = row as Row
    const offeringId = s(r.course_offering_id)
    const [offeringRes, rosterRes, marksRes] = await Promise.all([
      supabase.from("course_offerings").select(OFFERING_SELECT).eq("id", offeringId).maybeSingle(),
      supabase.rpc("offering_roster", { p_offering_id: offeringId }),
      supabase.from("session_attendance").select("student_id, status, note").eq("session_id", sessionId),
    ])
    if (offeringRes.error || !offeringRes.data || rosterRes.error || marksRes.error) {
      return { ok: false, message: "The register could not be loaded." }
    }
    const offering = mapOffering(offeringRes.data as Row)
    const marks = new Map((marksRes.data ?? []).map((m) => [s((m as Row).student_id), m as Row]))
    const entries: RegisterEntry[] = ((rosterRes.data ?? []) as Row[]).map((st) => {
      const m = marks.get(s(st.student_id))
      return {
        studentId: s(st.student_id),
        fullName: s(st.full_name) || "Student",
        studentNumber: s(st.student_number),
        status: m ? (s(m.status) as AttendanceStatus) : null,
        note: m?.note ? s(m.note) : null,
      }
    })
    return {
      ok: true,
      data: {
        offering,
        session: {
          id: s(r.id),
          kind: "class",
          date: s(r.session_date),
          startTime: r.start_time ? s(r.start_time) : null,
          endTime: r.end_time ? s(r.end_time) : null,
          topic: r.topic ? s(r.topic) : null,
          mode: s(r.mode) === "online" ? "online" : "in_person",
          location: r.location ? s(r.location) : null,
          cancelled: s(r.status) === "cancelled",
          marked: marks.size,
        },
        entries,
        canEdit: await canEditOffering(offering),
      },
    }
  } catch {
    return { ok: false, message: "The register could not be loaded." }
  }
}

/* ------------------------------ student ------------------------------ */

export type MyCourseAttendance = AttendanceCounts & {
  offeringId: string
  courseCode: string
  courseTitle: string
  sessions: Array<{
    id: string
    kind: "class" | "live"
    date: string
    startTime: string | null
    topic: string | null
    mode: string
    cancelled: boolean
    status: AttendanceStatus | null
    note: string | null
  }>
}

export async function getMyAttendance(
  createSessionClient: () => Promise<SupabaseClient> = createClient,
): Promise<Result<MyCourseAttendance[]>> {
  try {
    const supabase = await createSessionClient()
    const { data, error } = await supabase.rpc("my_attendance")
    if (error) return { ok: false, message: "Your attendance could not be loaded." }
    const courses = (data ?? []) as Row[]
    const out: MyCourseAttendance[] = []
    for (const c of courses) {
      const sessions = await supabase.rpc("my_attendance_sessions", { p_offering_id: s(c.offering_id) })
      out.push({
        offeringId: s(c.offering_id),
        courseCode: s(c.course_code),
        courseTitle: s(c.course_title),
        ...mapCounts(c),
        sessions: ((sessions.data ?? []) as Row[]).map((r) => ({
          id: s(r.session_id),
          kind: s(r.kind) === "live" ? "live" : "class",
          date: s(r.session_date),
          startTime: r.start_time ? s(r.start_time) : null,
          topic: r.topic ? s(r.topic) : null,
          mode: s(r.mode),
          cancelled: r.cancelled === true,
          status: r.status ? (s(r.status) as AttendanceStatus) : null,
          note: r.note ? s(r.note) : null,
        })),
      })
    }
    return { ok: true, data: out }
  } catch {
    return { ok: false, message: "Your attendance could not be loaded." }
  }
}

/* ------------------------------- admin ------------------------------- */

export async function getAdminAttendanceOverview(
  createSessionClient: () => Promise<SupabaseClient> = createClient,
): Promise<Result<OfferingOverview[]>> {
  try {
    const supabase = await createSessionClient()
    const { data, error } = await supabase.rpc("admin_attendance_overview")
    if (error) return { ok: false, message: "Attendance could not be loaded." }
    return {
      ok: true,
      data: ((data ?? []) as Row[]).map((r) => ({
        id: s(r.offering_id),
        courseCode: s(r.course_code),
        courseTitle: s(r.course_title),
        placement: s(r.instructor_name) || "No instructor",
        status: "",
        instructorId: null,
        students: n(r.students),
        sessionsHeld: n(r.sessions_held),
        averagePercent: r.average_percent == null ? null : n(r.average_percent),
        belowThreshold: n(r.below_threshold),
        unmarked: n(r.unmarked),
      })),
    }
  } catch {
    return { ok: false, message: "Attendance could not be loaded." }
  }
}
