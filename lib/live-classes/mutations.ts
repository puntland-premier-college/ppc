/**
 * Server-only Live Classes mutations (session client + RLS).
 * Never import from Client Components. Never use service_role.
 */

import type { SupabaseClient } from "@supabase/supabase-js"

import {
  authorizeInstructorCaller,
  type SessionLoader,
} from "@/lib/provisioning/authorize"
import { createClient } from "@/lib/supabase/server"

export type LiveClassMutationResult =
  | { ok: true; message: string; id?: string }
  | {
      ok: false
      code: "forbidden" | "validation" | "not_found" | "db_error"
      message: string
    }

export type LiveClassMutationDeps = {
  loadSession?: SessionLoader
  createSessionClient?: () => Promise<SupabaseClient>
}

async function resolveClient(
  deps?: LiveClassMutationDeps,
): Promise<SupabaseClient> {
  if (deps?.createSessionClient) return deps.createSessionClient()
  return createClient()
}

function str(formData: FormData, key: string): string {
  const value = formData.get(key)
  return typeof value === "string" ? value : ""
}

const STATUSES = ["scheduled", "live", "completed", "cancelled"] as const
const ATTENDANCE = ["present", "absent", "late", "excused"] as const

function normalizeTime(raw: string): string | null {
  const trimmed = raw.trim()
  if (!trimmed) return null
  if (/^\d{2}:\d{2}$/.test(trimmed)) return `${trimmed}:00`
  if (/^\d{2}:\d{2}:\d{2}$/.test(trimmed)) return trimmed
  return null
}

function normalizeDate(raw: string): string | null {
  const trimmed = raw.trim()
  if (!/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) return null
  return trimmed
}

function normalizeMeetUrl(raw: string): string | null {
  const trimmed = raw.trim()
  if (!trimmed) return null
  try {
    const url = new URL(trimmed)
    if (url.protocol !== "http:" && url.protocol !== "https:") return null
    return url.toString()
  } catch {
    return null
  }
}

export async function runCreateLiveClass(
  formData: FormData,
  deps?: LiveClassMutationDeps,
): Promise<LiveClassMutationResult> {
  const auth = await authorizeInstructorCaller(deps?.loadSession)
  if (!auth.ok) return { ok: false, code: "forbidden", message: auth.message }

  const title = str(formData, "title").trim()
  const courseOfferingId = str(formData, "courseOfferingId").trim()
  const scheduledDate = normalizeDate(str(formData, "scheduledDate"))
  const startTime = normalizeTime(str(formData, "startTime"))
  const endRaw = str(formData, "endTime").trim()
  const endTime = endRaw ? normalizeTime(endRaw) : null
  const meetUrl = normalizeMeetUrl(str(formData, "meetUrl"))
  const statusRaw = str(formData, "status").trim() || "scheduled"

  if (!title) {
    return { ok: false, code: "validation", message: "Title is required." }
  }
  if (!courseOfferingId) {
    return { ok: false, code: "validation", message: "Select a course offering." }
  }
  if (!scheduledDate) {
    return { ok: false, code: "validation", message: "Enter a valid date." }
  }
  if (!startTime) {
    return { ok: false, code: "validation", message: "Enter a valid start time." }
  }
  if (endRaw && !endTime) {
    return { ok: false, code: "validation", message: "Enter a valid end time." }
  }
  if (!STATUSES.includes(statusRaw as (typeof STATUSES)[number])) {
    return { ok: false, code: "validation", message: "Invalid status." }
  }
  if (str(formData, "meetUrl").trim() && !meetUrl) {
    return {
      ok: false,
      code: "validation",
      message: "Enter a valid http(s) meeting URL.",
    }
  }

  const supabase = await resolveClient(deps)
  const { data: canManage } = await supabase.rpc("instructor_can_manage_offering", {
    p_offering_id: courseOfferingId,
  })
  const { data: isAdmin } = await supabase.rpc("is_admin")
  if (!canManage && !isAdmin) {
    return {
      ok: false,
      code: "forbidden",
      message: "You are not authorized to schedule classes for this offering.",
    }
  }

  const { data, error } = await supabase
    .from("live_classes")
    .insert({
      title,
      course_offering_id: courseOfferingId,
      instructor_id: auth.actor.userId,
      scheduled_date: scheduledDate,
      start_time: startTime,
      end_time: endTime,
      meet_url: meetUrl,
      status: statusRaw,
    })
    .select("id")
    .maybeSingle()

  if (error || !data) {
    const msg = (error?.message ?? "").toLowerCase()
    if (msg.includes("does not match course offering instructor")) {
      return {
        ok: false,
        code: "forbidden",
        message:
          "You can only schedule live classes for offerings assigned to you.",
      }
    }
    return {
      ok: false,
      code: "db_error",
      message: "Live class could not be created.",
    }
  }

  return { ok: true, message: "Live class scheduled.", id: String(data.id) }
}

export async function runUpdateLiveClass(
  formData: FormData,
  deps?: LiveClassMutationDeps,
): Promise<LiveClassMutationResult> {
  const auth = await authorizeInstructorCaller(deps?.loadSession)
  if (!auth.ok) return { ok: false, code: "forbidden", message: auth.message }

  const liveClassId = str(formData, "liveClassId").trim()
  if (!liveClassId) {
    return { ok: false, code: "validation", message: "Live class id is required." }
  }

  const title = str(formData, "title").trim()
  const scheduledDate = normalizeDate(str(formData, "scheduledDate"))
  const startTime = normalizeTime(str(formData, "startTime"))
  const endRaw = str(formData, "endTime").trim()
  const endTime = endRaw ? normalizeTime(endRaw) : null
  const meetUrl = normalizeMeetUrl(str(formData, "meetUrl"))
  const statusRaw = str(formData, "status").trim() || "scheduled"

  if (!title) {
    return { ok: false, code: "validation", message: "Title is required." }
  }
  if (!scheduledDate) {
    return { ok: false, code: "validation", message: "Enter a valid date." }
  }
  if (!startTime) {
    return { ok: false, code: "validation", message: "Enter a valid start time." }
  }
  if (endRaw && !endTime) {
    return { ok: false, code: "validation", message: "Enter a valid end time." }
  }
  if (!STATUSES.includes(statusRaw as (typeof STATUSES)[number])) {
    return { ok: false, code: "validation", message: "Invalid status." }
  }
  if (str(formData, "meetUrl").trim() && !meetUrl) {
    return {
      ok: false,
      code: "validation",
      message: "Enter a valid http(s) meeting URL.",
    }
  }

  const supabase = await resolveClient(deps)
  const { data: existing, error: lookupError } = await supabase
    .from("live_classes")
    .select("id")
    .eq("id", liveClassId)
    .maybeSingle()
  if (lookupError) {
    return { ok: false, code: "db_error", message: "Live class could not be loaded." }
  }
  if (!existing) {
    return { ok: false, code: "not_found", message: "Live class not found." }
  }

  const { error } = await supabase
    .from("live_classes")
    .update({
      title,
      scheduled_date: scheduledDate,
      start_time: startTime,
      end_time: endTime,
      meet_url: meetUrl,
      status: statusRaw,
    })
    .eq("id", liveClassId)

  if (error) {
    return { ok: false, code: "db_error", message: "Live class could not be updated." }
  }
  return { ok: true, message: "Live class saved.", id: liveClassId }
}

export async function runCancelLiveClass(
  formData: FormData,
  deps?: LiveClassMutationDeps,
): Promise<LiveClassMutationResult> {
  const auth = await authorizeInstructorCaller(deps?.loadSession)
  if (!auth.ok) return { ok: false, code: "forbidden", message: auth.message }

  const liveClassId = str(formData, "liveClassId").trim()
  if (!liveClassId) {
    return { ok: false, code: "validation", message: "Live class id is required." }
  }

  const supabase = await resolveClient(deps)
  const { error } = await supabase
    .from("live_classes")
    .update({ status: "cancelled" })
    .eq("id", liveClassId)

  if (error) {
    return {
      ok: false,
      code: "db_error",
      message: "Live class could not be cancelled.",
    }
  }
  return { ok: true, message: "Live class cancelled.", id: liveClassId }
}

export async function runUpsertAttendance(
  formData: FormData,
  deps?: LiveClassMutationDeps,
): Promise<LiveClassMutationResult> {
  const auth = await authorizeInstructorCaller(deps?.loadSession)
  if (!auth.ok) return { ok: false, code: "forbidden", message: auth.message }

  const liveClassId = str(formData, "liveClassId").trim()
  const studentUserId = str(formData, "studentUserId").trim()
  const status = str(formData, "status").trim()
  if (!liveClassId || !studentUserId) {
    return { ok: false, code: "validation", message: "Student and class are required." }
  }
  if (!ATTENDANCE.includes(status as (typeof ATTENDANCE)[number])) {
    return { ok: false, code: "validation", message: "Invalid attendance status." }
  }

  const supabase = await resolveClient(deps)
  const { data: existing } = await supabase
    .from("attendance_records")
    .select("id")
    .eq("live_class_id", liveClassId)
    .eq("student_id", studentUserId)
    .maybeSingle()

  if (existing) {
    const { error } = await supabase
      .from("attendance_records")
      .update({ status })
      .eq("id", existing.id)
    if (error) {
      return { ok: false, code: "db_error", message: "Attendance could not be updated." }
    }
    return { ok: true, message: "Attendance updated.", id: String(existing.id) }
  }

  const { data, error } = await supabase
    .from("attendance_records")
    .insert({
      live_class_id: liveClassId,
      student_id: studentUserId,
      status,
    })
    .select("id")
    .maybeSingle()

  if (error || !data) {
    const msg = (error?.message ?? "").toLowerCase()
    if (msg.includes("not enrolled")) {
      return {
        ok: false,
        code: "validation",
        message: "Student is not enrolled in this course offering.",
      }
    }
    return { ok: false, code: "db_error", message: "Attendance could not be saved." }
  }
  return { ok: true, message: "Attendance saved.", id: String(data.id) }
}
