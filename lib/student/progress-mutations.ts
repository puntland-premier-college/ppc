/**
 * Student lesson_progress writes (session client + RLS).
 * Requires enrolled published lesson (student_can_track_lesson).
 * Never import from Client Components. Never use service_role.
 */

import type { SupabaseClient } from "@supabase/supabase-js"

import {
  authorizeStudentCaller,
  type SessionLoader,
} from "@/lib/provisioning/authorize"
import { createClient } from "@/lib/supabase/server"

export type ProgressMutationCode =
  | "forbidden"
  | "validation"
  | "not_found"
  | "db_error"
  | "privilege"

export type ProgressMutationResult =
  | { ok: true; message: string }
  | { ok: false; code: ProgressMutationCode; message: string }

export type ProgressMutationDeps = {
  loadSession?: SessionLoader
  createSessionClient?: () => Promise<SupabaseClient>
}

function str(formData: FormData, key: string): string {
  const value = formData.get(key)
  return typeof value === "string" ? value : ""
}

async function resolveClient(
  deps: ProgressMutationDeps,
): Promise<SupabaseClient> {
  if (deps.createSessionClient) return deps.createSessionClient()
  return createClient()
}

function mapWriteError(error: {
  code?: string
  message?: string
}): ProgressMutationResult {
  const pg = error.code ?? ""
  const msg = (error.message ?? "").toLowerCase()
  if (msg.includes("not enrolled") || msg.includes("enrollment")) {
    return {
      ok: false,
      code: "privilege",
      message:
        "Progress cannot be saved because you are not enrolled in this course, or the lesson is not published.",
    }
  }
  if (
    pg === "42501" ||
    msg.includes("permission denied") ||
    msg.includes("privilege") ||
    msg.includes("row-level security")
  ) {
    return {
      ok: false,
      code: "privilege",
      message:
        "You do not have permission to update progress for this lesson.",
    }
  }
  if (pg === "23514" || msg.includes("check constraint")) {
    return {
      ok: false,
      code: "validation",
      message: "Progress values are not valid for this lesson status.",
    }
  }
  return {
    ok: false,
    code: "db_error",
    message: "Lesson progress could not be saved. Please try again.",
  }
}

async function authorize(
  deps: ProgressMutationDeps,
): Promise<
  | { ok: true; userId: string }
  | { ok: false; result: ProgressMutationResult }
> {
  const auth = await authorizeStudentCaller(deps.loadSession)
  if (!auth.ok) {
    return {
      ok: false,
      result: { ok: false, code: "forbidden", message: auth.message },
    }
  }
  return { ok: true, userId: auth.actor.userId }
}

/**
 * Records that the student opened a lesson (in_progress + last_accessed_at).
 * Does not invent completion.
 */
export async function runRecordLessonAccess(
  formData: FormData,
  deps: ProgressMutationDeps = {},
): Promise<ProgressMutationResult> {
  const auth = await authorize(deps)
  if (!auth.ok) return auth.result

  const lessonId = str(formData, "lessonId").trim()
  if (!lessonId) {
    return { ok: false, code: "validation", message: "Lesson id is required." }
  }

  const client = await resolveClient(deps)
  const now = new Date().toISOString()

  const { data: existing } = await client
    .from("lesson_progress")
    .select("id, status, progress_percent, started_at")
    .eq("student_id", auth.userId)
    .eq("lesson_id", lessonId)
    .maybeSingle()

  if (existing?.id) {
    if (existing.status === "completed") {
      const { error } = await client
        .from("lesson_progress")
        .update({ last_accessed_at: now })
        .eq("id", existing.id)
      if (error) return mapWriteError(error)
      return { ok: true, message: "Progress updated." }
    }

    const { error } = await client
      .from("lesson_progress")
      .update({
        status: "in_progress",
        progress_percent:
          existing.status === "not_started"
            ? 0
            : Number(existing.progress_percent ?? 0),
        started_at: existing.started_at ?? now,
        last_accessed_at: now,
      })
      .eq("id", existing.id)
    if (error) return mapWriteError(error)
    return { ok: true, message: "Progress updated." }
  }

  const { data, error } = await client
    .from("lesson_progress")
    .insert({
      student_id: auth.userId,
      lesson_id: lessonId,
      status: "in_progress",
      progress_percent: 0,
      started_at: now,
      last_accessed_at: now,
    })
    .select("id")
    .maybeSingle()

  if (error) return mapWriteError(error)
  if (!data?.id) {
    return {
      ok: false,
      code: "privilege",
      message:
        "Progress could not be created. Confirm you are enrolled and the lesson is published.",
    }
  }
  return { ok: true, message: "Lesson started." }
}

/** Marks a published enrolled lesson completed (100%). */
export async function runMarkLessonComplete(
  formData: FormData,
  deps: ProgressMutationDeps = {},
): Promise<ProgressMutationResult> {
  const auth = await authorize(deps)
  if (!auth.ok) return auth.result

  const lessonId = str(formData, "lessonId").trim()
  if (!lessonId) {
    return { ok: false, code: "validation", message: "Lesson id is required." }
  }

  const client = await resolveClient(deps)
  const now = new Date().toISOString()

  const { data: existing } = await client
    .from("lesson_progress")
    .select("id, started_at")
    .eq("student_id", auth.userId)
    .eq("lesson_id", lessonId)
    .maybeSingle()

  if (existing?.id) {
    const { error } = await client
      .from("lesson_progress")
      .update({
        status: "completed",
        progress_percent: 100,
        started_at: existing.started_at ?? now,
        completed_at: now,
        last_accessed_at: now,
      })
      .eq("id", existing.id)
    if (error) return mapWriteError(error)
    return { ok: true, message: "Lesson marked complete." }
  }

  const { data, error } = await client
    .from("lesson_progress")
    .insert({
      student_id: auth.userId,
      lesson_id: lessonId,
      status: "completed",
      progress_percent: 100,
      started_at: now,
      completed_at: now,
      last_accessed_at: now,
    })
    .select("id")
    .maybeSingle()

  if (error) return mapWriteError(error)
  if (!data?.id) {
    return {
      ok: false,
      code: "privilege",
      message:
        "Progress could not be created. Confirm you are enrolled and the lesson is published.",
    }
  }
  return { ok: true, message: "Lesson marked complete." }
}
