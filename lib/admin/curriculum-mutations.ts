/**
 * Server-only program curriculum writes (session client + RLS; writes stay is_admin()).
 * courses keeps the master record; program_courses holds the program-specific placement.
 * Removing a course from a program never deletes the master course.
 */

import type { SupabaseClient } from "@supabase/supabase-js"

import { COURSE_CODE_RE } from "@/lib/admin/course-mutations"
import {
  MAX_CURRICULUM_SEMESTERS,
  parseCurriculumCourseType,
  parseSemesterNumber,
} from "@/lib/admin/curriculum-shared"
import { authorizeAdminCaller, type SessionLoader } from "@/lib/provisioning/authorize"
import { createClient } from "@/lib/supabase/server"

export type CurriculumMutationResult =
  | { ok: true; message: string; id?: string }
  | {
      ok: false
      code: "forbidden" | "validation" | "not_found" | "duplicate" | "db_error" | "privilege"
      message: string
    }

export type CurriculumMutationDeps = {
  loadSession?: SessionLoader
  createSessionClient?: () => Promise<SupabaseClient>
}

function str(formData: FormData, key: string): string {
  const value = formData.get(key)
  return typeof value === "string" ? value : ""
}

async function authorize(deps: CurriculumMutationDeps): Promise<CurriculumMutationResult | null> {
  const authz = await authorizeAdminCaller(deps.loadSession, { section: "courses", level: "manage" })
  return authz.ok ? null : { ok: false, code: "forbidden", message: authz.message }
}

async function resolveClient(deps: CurriculumMutationDeps): Promise<SupabaseClient> {
  return deps.createSessionClient ? deps.createSessionClient() : createClient()
}

function mapError(error: { code?: string; message?: string } | null, what: string): CurriculumMutationResult {
  const pg = error?.code ?? ""
  const msg = (error?.message ?? "").toLowerCase()
  if (pg === "23505" || msg.includes("duplicate")) {
    return {
      ok: false,
      code: "duplicate",
      message:
        what === "course"
          ? "A course with this code already exists. Add it as an existing course instead."
          : "This course is already in the program curriculum.",
    }
  }
  if (pg === "42501" || msg.includes("permission denied") || msg.includes("row-level security")) {
    return { ok: false, code: "privilege", message: "You are not allowed to change the curriculum." }
  }
  if (pg === "23514") {
    return { ok: false, code: "validation", message: "One of the values is out of range." }
  }
  return { ok: false, code: "db_error", message: `The ${what} could not be saved.` }
}

function parseCredits(raw: string): number | null | undefined {
  const t = raw.trim()
  if (!t) return null
  const n = Number(t)
  if (!Number.isFinite(n) || n <= 0 || n > 60) return undefined
  return n
}

async function nextSortOrder(client: SupabaseClient, programId: string): Promise<number> {
  const { data } = await client
    .from("program_courses")
    .select("sort_order")
    .eq("program_id", programId)
    .order("sort_order", { ascending: false })
    .limit(1)
  const top = Array.isArray(data) && data[0] ? Number(data[0].sort_order) : 0
  return Number.isFinite(top) ? top + 1 : 1
}

/**
 * Adds a course to a program semester. mode=existing links a master course; mode=new
 * creates the master course first (code, title, credits) and then links it.
 */
export async function runAddCurriculumCourse(
  formData: FormData,
  deps: CurriculumMutationDeps = {},
): Promise<CurriculumMutationResult> {
  const denied = await authorize(deps)
  if (denied) return denied

  const programId = str(formData, "programId").trim()
  const mode = str(formData, "mode").trim() === "new" ? "new" : "existing"
  const semester = parseSemesterNumber(str(formData, "semesterNumber"))
  const courseType = parseCurriculumCourseType(str(formData, "courseType")) ?? "core"
  const isRequired = str(formData, "isRequired").trim().toLowerCase() !== "false"

  if (!programId) return { ok: false, code: "validation", message: "Program is required." }
  if (semester === undefined) {
    return { ok: false, code: "validation", message: `Semester must be between 1 and ${MAX_CURRICULUM_SEMESTERS}.` }
  }

  const client = await resolveClient(deps)
  let courseId = str(formData, "courseId").trim()
  let created = false

  if (mode === "new") {
    const code = str(formData, "code").trim().toUpperCase()
    const title = str(formData, "title").trim()
    const credits = parseCredits(str(formData, "credits"))
    if (!COURSE_CODE_RE.test(code)) {
      return {
        ok: false,
        code: "validation",
        message: "Course code must start with a letter and use 2–16 letters, numbers or dashes (e.g. DN134).",
      }
    }
    if (title.length < 2) return { ok: false, code: "validation", message: "Course title is required." }
    if (credits === undefined) {
      return { ok: false, code: "validation", message: "Credit hours must be a number greater than 0." }
    }
    const { data, error } = await client
      .from("courses")
      .insert({
        code,
        title,
        credits,
        status: "active",
        // Master type only knows core/elective; practical lives on the program assignment.
        course_type: courseType === "elective" ? "elective" : "core",
      })
      .select("id")
      .maybeSingle()
    if (error || !data?.id) return mapError(error, "course")
    courseId = String(data.id)
    created = true
  }

  if (!courseId) return { ok: false, code: "validation", message: "Choose a course to add." }

  const { data, error } = await client
    .from("program_courses")
    .insert({
      program_id: programId,
      course_id: courseId,
      semester_number: semester,
      course_type: courseType,
      is_required: isRequired,
      sort_order: await nextSortOrder(client, programId),
    })
    .select("id")
    .maybeSingle()
  if (error || !data?.id) {
    const mapped = mapError(error, "curriculum entry")
    if (created && !mapped.ok) {
      mapped.message += " The new course was created and can be added from “Existing course”."
    }
    return mapped
  }

  return {
    ok: true,
    id: String(data.id),
    message: created ? "Course created and added to the curriculum." : "Course added to the curriculum.",
  }
}

/** Changes a course's semester, type or required flag within one program. */
export async function runUpdateCurriculumPlacement(
  formData: FormData,
  deps: CurriculumMutationDeps = {},
): Promise<CurriculumMutationResult> {
  const denied = await authorize(deps)
  if (denied) return denied

  const id = str(formData, "programCourseId").trim()
  const semester = parseSemesterNumber(str(formData, "semesterNumber"))
  const courseType = parseCurriculumCourseType(str(formData, "courseType"))
  const isRequired = str(formData, "isRequired").trim().toLowerCase() !== "false"

  if (!id) return { ok: false, code: "validation", message: "Curriculum entry is required." }
  if (semester === undefined) {
    return { ok: false, code: "validation", message: `Semester must be between 1 and ${MAX_CURRICULUM_SEMESTERS}.` }
  }
  if (!courseType) return { ok: false, code: "validation", message: "Choose a course type." }

  const client = await resolveClient(deps)
  const { data, error } = await client
    .from("program_courses")
    .update({ semester_number: semester, course_type: courseType, is_required: isRequired })
    .eq("id", id)
    .select("id")
  if (error) return mapError(error, "curriculum entry")
  if (!data?.length) return { ok: false, code: "not_found", message: "Curriculum entry not found." }
  return { ok: true, id, message: "Curriculum placement updated." }
}

/** Removes a course from one program. The master course and other programs are untouched. */
export async function runRemoveCurriculumCourse(
  formData: FormData,
  deps: CurriculumMutationDeps = {},
): Promise<CurriculumMutationResult> {
  const denied = await authorize(deps)
  if (denied) return denied

  const id = str(formData, "programCourseId").trim()
  if (!id) return { ok: false, code: "validation", message: "Curriculum entry is required." }

  const client = await resolveClient(deps)
  const { data, error } = await client.from("program_courses").delete().eq("id", id).select("id")
  if (error) return mapError(error, "curriculum entry")
  if (!data?.length) return { ok: false, code: "not_found", message: "Curriculum entry not found." }
  return { ok: true, id, message: "Course removed from this program. The course itself was not deleted." }
}

/** Sets how many curriculum semesters a program has (never fewer than the highest one in use). */
export async function runSetProgramSemesterCount(
  formData: FormData,
  deps: CurriculumMutationDeps = {},
): Promise<CurriculumMutationResult> {
  const denied = await authorize(deps)
  if (denied) return denied

  const programId = str(formData, "programId").trim()
  const count = parseSemesterNumber(str(formData, "semesterCount"))
  if (!programId) return { ok: false, code: "validation", message: "Program is required." }
  if (!count) {
    return { ok: false, code: "validation", message: `Semesters must be between 1 and ${MAX_CURRICULUM_SEMESTERS}.` }
  }

  const client = await resolveClient(deps)
  const { data: used } = await client
    .from("program_courses")
    .select("semester_number")
    .eq("program_id", programId)
    .order("semester_number", { ascending: false, nullsFirst: false })
    .limit(1)
  const highest = Array.isArray(used) && used[0]?.semester_number ? Number(used[0].semester_number) : 0
  if (count < highest) {
    return {
      ok: false,
      code: "validation",
      message: `Semester ${highest} still has courses. Move them before reducing the program to ${count} semesters.`,
    }
  }

  const { data, error } = await client
    .from("programs")
    .update({ semester_count: count })
    .eq("id", programId)
    .select("id")
  if (error) return mapError(error, "program")
  if (!data?.length) return { ok: false, code: "not_found", message: "Program not found." }
  return { ok: true, id: programId, message: `Program now has ${count} semesters.` }
}
