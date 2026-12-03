/**
 * Attendance writes. The database RPCs decide who may change an offering
 * (its instructor, or an admin whose role can change Courses); this layer
 * validates input and turns errors into plain messages.
 */

import type { SupabaseClient } from "@supabase/supabase-js"

import { ATTENDANCE_STATUSES, type AttendanceStatus } from "@/lib/attendance/shared"
import { getPortalSession } from "@/lib/auth/access"
import { sessionAllows, type SessionLoader } from "@/lib/provisioning/authorize"
import { createClient } from "@/lib/supabase/server"

export type AttendanceResult = { ok: true; message: string; id?: string } | { ok: false; message: string }

type Deps = { loadSession?: SessionLoader; createSessionClient?: () => Promise<SupabaseClient> }

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
const DATE = /^\d{4}-\d{2}-\d{2}$/
const TIME = /^([01]\d|2[0-3]):[0-5]\d$/
const str = (fd: FormData, k: string) => {
  const v = fd.get(k)
  return typeof v === "string" ? v.trim() : ""
}

async function gate(deps: Deps): Promise<AttendanceResult | null> {
  const session = await (deps.loadSession ?? getPortalSession)()
  if (!session) return { ok: false, message: "Sign in again." }
  if (session.roles.includes("instructor")) return null
  if (session.roles.includes("admin") && sessionAllows(session, { section: "courses", level: "manage" })) return null
  return { ok: false, message: "Only the course instructor or an admin who manages courses can change attendance." }
}

function dbMessage(error: { code?: string; message?: string }, fallback: string): string {
  const msg = error.message ?? ""
  if (/^(You|This|The|Choose|A student|Session|Invalid|Notes|Attendance)/.test(msg)) return msg
  if (error.code === "42501") return "You can only manage attendance for courses you teach."
  return fallback
}

export async function runSaveSession(formData: FormData, deps: Deps = {}): Promise<AttendanceResult> {
  const denied = await gate(deps)
  if (denied) return denied
  const sessionId = str(formData, "sessionId")
  const offeringId = str(formData, "offeringId")
  const date = str(formData, "date")
  const start = str(formData, "startTime")
  const end = str(formData, "endTime")
  const topic = str(formData, "topic")
  const mode = str(formData, "mode") || "in_person"
  const location = str(formData, "location")

  if (sessionId && !UUID.test(sessionId)) return { ok: false, message: "Session not found." }
  if (!sessionId && !UUID.test(offeringId)) return { ok: false, message: "Course not found." }
  if (!DATE.test(date)) return { ok: false, message: "Choose the date of the class." }
  if (start && !TIME.test(start)) return { ok: false, message: "Enter a valid start time." }
  if (end && !TIME.test(end)) return { ok: false, message: "Enter a valid end time." }
  if (start && end && end <= start) return { ok: false, message: "The class must end after it starts." }
  if (mode !== "in_person" && mode !== "online") return { ok: false, message: "Choose in person or online." }
  if (topic.length > 200) return { ok: false, message: "Topic must be 200 characters or fewer." }
  if (location.length > 200) return { ok: false, message: "Room or link must be 200 characters or fewer." }

  try {
    const supabase = await (deps.createSessionClient ?? createClient)()
    const { data, error } = await supabase.rpc("save_class_session", {
      p_session_id: sessionId || null,
      p_offering_id: offeringId || null,
      p_session_date: date,
      p_start_time: start || null,
      p_end_time: end || null,
      p_topic: topic || null,
      p_mode: mode,
      p_location: location || null,
    })
    if (error) return { ok: false, message: dbMessage(error, "The session could not be saved.") }
    return { ok: true, message: sessionId ? "Session updated." : "Session added.", id: String(data ?? sessionId) }
  } catch {
    return { ok: false, message: "The session could not be saved." }
  }
}

export async function runSetSessionCancelled(formData: FormData, deps: Deps = {}): Promise<AttendanceResult> {
  const denied = await gate(deps)
  if (denied) return denied
  const sessionId = str(formData, "sessionId")
  const cancelled = str(formData, "cancelled") === "true"
  if (!UUID.test(sessionId)) return { ok: false, message: "Session not found." }
  try {
    const supabase = await (deps.createSessionClient ?? createClient)()
    const { error } = await supabase.rpc("set_class_session_cancelled", { p_session_id: sessionId, p_cancelled: cancelled })
    if (error) return { ok: false, message: dbMessage(error, "The session could not be changed.") }
    return { ok: true, message: cancelled ? "Session cancelled. It no longer counts for attendance." : "Session restored." }
  } catch {
    return { ok: false, message: "The session could not be changed." }
  }
}

export async function runDeleteSession(formData: FormData, deps: Deps = {}): Promise<AttendanceResult> {
  const denied = await gate(deps)
  if (denied) return denied
  const sessionId = str(formData, "sessionId")
  if (!UUID.test(sessionId)) return { ok: false, message: "Session not found." }
  try {
    const supabase = await (deps.createSessionClient ?? createClient)()
    const { error } = await supabase.rpc("delete_class_session", { p_session_id: sessionId })
    if (error) return { ok: false, message: dbMessage(error, "The session could not be deleted.") }
    return { ok: true, message: "Session deleted." }
  } catch {
    return { ok: false, message: "The session could not be deleted." }
  }
}

const VALID = new Set(ATTENDANCE_STATUSES.map((s) => s.value))

/** recordsJson: [{studentId, status, note?}] — only students with a status are sent. */
export async function runSaveRegister(formData: FormData, deps: Deps = {}): Promise<AttendanceResult> {
  const denied = await gate(deps)
  if (denied) return denied
  const sessionId = str(formData, "sessionId")
  if (!UUID.test(sessionId)) return { ok: false, message: "Session not found." }
  let parsed: unknown
  try {
    parsed = JSON.parse(str(formData, "records") || "[]")
  } catch {
    return { ok: false, message: "The register could not be read. Refresh and try again." }
  }
  if (!Array.isArray(parsed)) return { ok: false, message: "The register could not be read." }
  const records: Array<{ studentId: string; status: AttendanceStatus; note: string | null }> = []
  for (const item of parsed) {
    const r = item as Record<string, unknown>
    const studentId = typeof r.studentId === "string" ? r.studentId : ""
    const status = typeof r.status === "string" ? r.status : ""
    const note = typeof r.note === "string" ? r.note.trim() : ""
    if (!UUID.test(studentId)) return { ok: false, message: "A student on the list is not valid." }
    if (!VALID.has(status as AttendanceStatus)) return { ok: false, message: "Choose Present, Late, Absent or Excused for each student." }
    if (note.length > 300) return { ok: false, message: "Notes must be 300 characters or fewer." }
    records.push({ studentId, status: status as AttendanceStatus, note: note || null })
  }
  if (!records.length) return { ok: false, message: "Mark at least one student." }
  try {
    const supabase = await (deps.createSessionClient ?? createClient)()
    const { error } = await supabase.rpc("save_session_attendance", { p_session_id: sessionId, p_records: records })
    if (error) return { ok: false, message: dbMessage(error, "Attendance could not be saved.") }
    return { ok: true, message: `Attendance saved for ${records.length} student${records.length === 1 ? "" : "s"}.` }
  } catch {
    return { ok: false, message: "Attendance could not be saved." }
  }
}
