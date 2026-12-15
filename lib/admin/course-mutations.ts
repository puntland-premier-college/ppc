/**
 * Server-only admin course create/update/assign (session client + RLS).
 * Never import from Client Components. Never use a privileged admin client here.
 */

import type { SupabaseClient } from "@supabase/supabase-js"

import {
  toDbCourseLevel,
  toDbCourseType,
} from "@/lib/admin/course-catalog-fields"
import {
  appendOfferingSyncMessage,
  enrollActiveStudentsInOffering,
  type CourseEnrollmentSyncResult,
} from "@/lib/admin/course-enrollment-sync"
import { uploadCourseThumbnail } from "@/lib/admin/course-storage"
import { toDbCourseStatus } from "@/lib/admin/courses"
import {
  authorizeAdminCaller,
  type SessionLoader,
} from "@/lib/provisioning/authorize"
import { createClient } from "@/lib/supabase/server"

export type CourseMutationCode =
  | "forbidden"
  | "validation"
  | "not_found"
  | "duplicate"
  | "db_error"
  | "privilege"

export type CourseMutationResult =
  | { ok: true; message: string; code: string }
  | { ok: false; code: CourseMutationCode; message: string }

export type CourseMutationDeps = {
  loadSession?: SessionLoader
  createSessionClient?: () => Promise<SupabaseClient>
  /** Test seam; defaults to enrollActiveStudentsInOffering. */
  syncOfferingEnrollments?: (
    supabase: SupabaseClient,
    input: { offeringId: string },
  ) => Promise<CourseEnrollmentSyncResult>
}

/** Course codes: start with a letter; letters/digits/hyphen; 2–16 chars. */
export const COURSE_CODE_RE = /^[A-Z][A-Z0-9-]{1,15}$/

function str(formData: FormData, key: string): string {
  const value = formData.get(key)
  return typeof value === "string" ? value : ""
}

function trimOrNull(value: string): string | null {
  const t = value.trim()
  return t.length === 0 ? null : t
}

async function resolveClient(
  deps: CourseMutationDeps,
): Promise<SupabaseClient> {
  if (deps.createSessionClient) return deps.createSessionClient()
  return createClient()
}

async function syncNewOfferingEnrollments(
  supabase: SupabaseClient,
  offeringId: string,
  deps: CourseMutationDeps,
): Promise<CourseEnrollmentSyncResult> {
  const sync =
    deps.syncOfferingEnrollments ?? enrollActiveStudentsInOffering
  return sync(supabase, { offeringId })
}

function mapWriteError(
  error: { code?: string; message?: string },
  entity = "course",
): CourseMutationResult {
  const pg = error.code ?? ""
  const msg = (error.message ?? "").toLowerCase()
  // Database rules (e.g. offering vs curriculum semester) explain themselves.
  if (pg === "P0001" && (error.message ?? "").startsWith("PPC: ")) {
    return { ok: false, code: "validation", message: (error.message ?? "").slice(5) }
  }
  if (pg === "23505" || msg.includes("duplicate") || msg.includes("unique")) {
    return {
      ok: false,
      code: "duplicate",
      message:
        entity === "offering"
          ? "This course already has an offering for that semester and instructor."
          : "A course with this code already exists.",
    }
  }
  if (pg === "23503" || msg.includes("foreign key")) {
    return {
      ok: false,
      code: "validation",
      message: "A selected program, semester, or instructor is invalid.",
    }
  }
  if (
    pg === "42501" ||
    msg.includes("permission denied") ||
    msg.includes("privilege")
  ) {
    return {
      ok: false,
      code: "privilege",
      message:
        "Course writes are not granted for this environment yet. Apply the courses admin write grants migration locally, then retry.",
    }
  }
  return {
    ok: false,
    code: "db_error",
    message: "The course could not be saved. Please try again.",
  }
}

type ValidatedCourseFields = {
  title: string
  description: string | null
  shortDescription: string | null
  credits: number | null
  status: "active" | "inactive" | "archived"
  level: "year_1" | "year_2" | "year_3" | "year_4" | null
  courseType: "core" | "elective" | null
  language: string | null
  durationWeeks: number | null
}

function isMissingCatalogColumn(error: { message?: string; code?: string } | null): boolean {
  if (!error) return false
  const msg = (error.message ?? "").toLowerCase()
  return (
    (msg.includes("column") && msg.includes("does not exist")) ||
    msg.includes("schema cache") ||
    msg.includes("could not find the")
  )
}

function validateCourseFields(
  formData: FormData,
):
  | { ok: true; fields: ValidatedCourseFields }
  | { ok: false; result: CourseMutationResult } {
  const title = str(formData, "name").trim()
  const description = trimOrNull(str(formData, "description"))
  const shortDescription = trimOrNull(str(formData, "shortDescription"))
  const creditsRaw = str(formData, "credits").trim()
  const durationRaw = str(formData, "durationWeeks").trim()
  const language = trimOrNull(str(formData, "language"))
  const status = toDbCourseStatus(str(formData, "status"))
  const level = toDbCourseLevel(str(formData, "level"))
  const courseType = toDbCourseType(str(formData, "courseType"))

  if (title.length < 2) {
    return {
      ok: false,
      result: {
        ok: false,
        code: "validation",
        message: "Course name is required.",
      },
    }
  }
  if (!status) {
    return {
      ok: false,
      result: {
        ok: false,
        code: "validation",
        message: "Status must be Active, Inactive, or Archived.",
      },
    }
  }
  if (level === undefined) {
    return {
      ok: false,
      result: {
        ok: false,
        code: "validation",
        message: "Course level must be Year 1–Year 4.",
      },
    }
  }
  if (courseType === undefined) {
    return {
      ok: false,
      result: {
        ok: false,
        code: "validation",
        message: "Course type must be Core or Elective.",
      },
    }
  }
  if (shortDescription && shortDescription.length > 500) {
    return {
      ok: false,
      result: {
        ok: false,
        code: "validation",
        message: "Short description must be 500 characters or fewer.",
      },
    }
  }

  let credits: number | null = null
  if (creditsRaw) {
    const n = Number(creditsRaw)
    if (!Number.isFinite(n) || n <= 0) {
      return {
        ok: false,
        result: {
          ok: false,
          code: "validation",
          message: "Credit hours must be a positive number.",
        },
      }
    }
    credits = n
  }

  let durationWeeks: number | null = null
  if (durationRaw) {
    const n = Number(durationRaw)
    if (!Number.isInteger(n) || n <= 0) {
      return {
        ok: false,
        result: {
          ok: false,
          code: "validation",
          message: "Duration must be a positive whole number of weeks.",
        },
      }
    }
    durationWeeks = n
  }

  return {
    ok: true,
    fields: {
      title,
      description,
      shortDescription,
      credits,
      status,
      level: level ?? null,
      courseType: courseType ?? null,
      language,
      durationWeeks,
    },
  }
}

function catalogWritePayload(fields: ValidatedCourseFields) {
  return {
    title: fields.title,
    description: fields.description,
    short_description: fields.shortDescription,
    credits: fields.credits,
    status: fields.status,
    level: fields.level,
    course_type: fields.courseType,
    language: fields.language,
    duration_weeks: fields.durationWeeks,
  }
}

function legacyWritePayload(fields: ValidatedCourseFields) {
  return {
    title: fields.title,
    description: fields.description,
    credits: fields.credits,
    status: fields.status,
  }
}

async function upsertCurriculumLink(
  supabase: SupabaseClient,
  courseId: string,
  programId: string,
  isRequired: boolean,
): Promise<CourseMutationResult | null> {
  const existing = await supabase
    .from("program_courses")
    .select("id")
    .eq("course_id", courseId)
    .eq("program_id", programId)
    .maybeSingle()
  if (existing.error) return mapWriteError(existing.error)
  if (existing.data?.id) {
    const { error } = await supabase
      .from("program_courses")
      .update({ is_required: isRequired })
      .eq("id", existing.data.id)
    if (error) return mapWriteError(error)
    return null
  }
  const { error } = await supabase.from("program_courses").insert({
    program_id: programId,
    course_id: courseId,
    is_required: isRequired,
    sort_order: 0,
  })
  if (error) return mapWriteError(error)
  return null
}

export async function runCreateCourse(
  formData: FormData,
  deps: CourseMutationDeps = {},
): Promise<CourseMutationResult> {
  const authz = await authorizeAdminCaller(deps.loadSession, { section: "courses", level: "manage" })
  if (!authz.ok) {
    return { ok: false, code: "forbidden", message: authz.message }
  }

  const code = str(formData, "code").trim().toUpperCase()
  if (!code || !COURSE_CODE_RE.test(code)) {
    return {
      ok: false,
      code: "validation",
      message:
        "Course code must be 2–16 characters, start with a letter, and use only letters, numbers, or hyphens.",
    }
  }

  const validated = validateCourseFields(formData)
  if (!validated.ok) return validated.result
  const fields = validated.fields

  const semesterId = str(formData, "semesterId").trim()
  const instructorUserId = str(formData, "instructorUserId").trim()
  const programId = str(formData, "programId").trim()
  const curriculumRequired =
    str(formData, "curriculumRequired").trim().toLowerCase() !== "optional"
  if ((semesterId && !instructorUserId) || (!semesterId && instructorUserId)) {
    return {
      ok: false,
      code: "validation",
      message:
        "To place a course in a semester, select both a semester and an instructor (or leave both empty).",
    }
  }
  if (semesterId && instructorUserId && !programId) {
    return {
      ok: false,
      code: "validation",
      message: "Select a program when creating a course offering.",
    }
  }

  try {
    const supabase = await resolveClient(deps)
    const { data: existing, error: lookupError } = await supabase
      .from("courses")
      .select("code")
      .eq("code", code)
      .maybeSingle()

    if (lookupError) return mapWriteError(lookupError)
    if (existing) {
      return {
        ok: false,
        code: "duplicate",
        message: "A course with this code already exists.",
      }
    }

    let inserted: { id: string } | null = null
    let error: { code?: string; message?: string } | null = null
    const fullInsert = await supabase
      .from("courses")
      .insert({ code, ...catalogWritePayload(fields) })
      .select("id")
      .maybeSingle()
    inserted = fullInsert.data
    error = fullInsert.error
    if (error && isMissingCatalogColumn(error)) {
      const legacyInsert = await supabase
        .from("courses")
        .insert({ code, ...legacyWritePayload(fields) })
        .select("id")
        .maybeSingle()
      inserted = legacyInsert.data
      error = legacyInsert.error
    }

    if (error) return mapWriteError(error)
    if (!inserted?.id) {
      return {
        ok: false,
        code: "db_error",
        message: "The course could not be saved. Please try again.",
      }
    }

    let message = `Course ${code} created successfully.`

    const thumbnail = formData.get("thumbnail")
    if (thumbnail instanceof File && thumbnail.size > 0) {
      const uploaded = await uploadCourseThumbnail(
        String(inserted.id),
        thumbnail,
        { createSessionClient: deps.createSessionClient },
      )
      if (uploaded.ok) {
        const thumbUpdate = await supabase
          .from("courses")
          .update({ thumbnail_path: uploaded.data.storagePath })
          .eq("id", inserted.id)
        if (thumbUpdate.error && !isMissingCatalogColumn(thumbUpdate.error)) {
          message += " Thumbnail upload could not be saved on the course record."
        }
      } else {
        message += ` ${uploaded.message}`
      }
    }

    if (programId) {
      const curriculumError = await upsertCurriculumLink(
        supabase,
        String(inserted.id),
        programId,
        curriculumRequired,
      )
      if (curriculumError) return curriculumError
      message += " Added to program curriculum."
    }

    if (semesterId && instructorUserId && programId) {
      const { data: offering, error: offeringError } = await supabase
        .from("course_offerings")
        .insert({
          course_id: inserted.id,
          program_id: programId,
          semester_id: semesterId,
          instructor_id: instructorUserId,
          status: "active",
        })
        .select("id")
        .maybeSingle()
      if (offeringError) return mapWriteError(offeringError, "offering")
      if (offering?.id) {
        const courseSync = await syncNewOfferingEnrollments(
          supabase,
          String(offering.id),
          deps,
        )
        message = appendOfferingSyncMessage(message, courseSync)
      }
    }

    return {
      ok: true,
      code,
      message,
    }
  } catch {
    return {
      ok: false,
      code: "db_error",
      message: "The course could not be saved. Please try again.",
    }
  }
}

export async function runUpdateCourse(
  formData: FormData,
  deps: CourseMutationDeps = {},
): Promise<CourseMutationResult> {
  const authz = await authorizeAdminCaller(deps.loadSession, { section: "courses", level: "manage" })
  if (!authz.ok) {
    return { ok: false, code: "forbidden", message: authz.message }
  }

  const code = str(formData, "code").trim().toUpperCase()
  if (!code || !COURSE_CODE_RE.test(code)) {
    return {
      ok: false,
      code: "validation",
      message: "A valid course code is required.",
    }
  }

  const validated = validateCourseFields(formData)
  if (!validated.ok) return validated.result
  const fields = validated.fields
  const programId = str(formData, "programId").trim()
  const curriculumRequired =
    str(formData, "curriculumRequired").trim().toLowerCase() !== "optional"

  try {
    const supabase = await resolveClient(deps)
    const { data: existing, error: lookupError } = await supabase
      .from("courses")
      .select("id, code")
      .eq("code", code)
      .maybeSingle()

    if (lookupError) return mapWriteError(lookupError)
    if (!existing) {
      return { ok: false, code: "not_found", message: "Course not found." }
    }

    let error: { code?: string; message?: string } | null = null
    let count: number | null = null
    const fullUpdate = await supabase
      .from("courses")
      .update(catalogWritePayload(fields), { count: "exact" })
      .eq("code", code)
    error = fullUpdate.error
    count = fullUpdate.count
    if (error && isMissingCatalogColumn(error)) {
      const legacyUpdate = await supabase
        .from("courses")
        .update(legacyWritePayload(fields), { count: "exact" })
        .eq("code", code)
      error = legacyUpdate.error
      count = legacyUpdate.count
    }

    if (error) return mapWriteError(error)
    if (count === 0) {
      return { ok: false, code: "not_found", message: "Course not found." }
    }

    let message = `Course ${code} updated successfully.`

    const thumbnail = formData.get("thumbnail")
    if (thumbnail instanceof File && thumbnail.size > 0) {
      const uploaded = await uploadCourseThumbnail(
        String(existing.id),
        thumbnail,
        { createSessionClient: deps.createSessionClient },
      )
      if (uploaded.ok) {
        const thumbUpdate = await supabase
          .from("courses")
          .update({ thumbnail_path: uploaded.data.storagePath })
          .eq("id", existing.id)
        if (thumbUpdate.error && !isMissingCatalogColumn(thumbUpdate.error)) {
          message += " Thumbnail upload could not be saved on the course record."
        }
      } else {
        message += ` ${uploaded.message}`
      }
    }

    if (programId) {
      const curriculumError = await upsertCurriculumLink(
        supabase,
        String(existing.id),
        programId,
        curriculumRequired,
      )
      if (curriculumError) return curriculumError
    }

    return {
      ok: true,
      code,
      message,
    }
  } catch {
    return {
      ok: false,
      code: "db_error",
      message: "The course could not be saved. Please try again.",
    }
  }
}

/**
 * Assign or reassign the primary offering instructor.
 * Creates an offering when none exists (semester required).
 * Clears assignment is not supported (instructor_id is NOT NULL).
 */
type AssignableOffering = {
  id: string
  status: string | null
  program_id?: string | null
  semester_id?: string | null
  instructor_id?: string | null
}

/**
 * Which offering an instructor assignment updates. Offerings now exist per programme semester
 * (opened automatically from the curriculum, often without an instructor), so prefer the exact
 * programme + semester, then an unassigned offering of the programme, then any offering of the
 * programme, then the course's primary offering by status.
 */
export function pickOfferingForAssignment(
  offerings: AssignableOffering[],
  programId: string,
  semesterId: string,
): AssignableOffering | undefined {
  const rank = (s: string | null) => (s === "active" ? 0 : s === "planned" ? 1 : s === "completed" ? 2 : 3)
  const byStatus = (list: AssignableOffering[]) =>
    list.slice().sort((a, b) => rank(a.status) - rank(b.status))[0]
  const live = offerings.filter((o) => o.status !== "cancelled")
  if (programId && semesterId) {
    const exact = byStatus(live.filter((o) => o.program_id === programId && o.semester_id === semesterId))
    if (exact) return exact
  }
  if (programId) {
    const inProgram = live.filter((o) => o.program_id === programId)
    const unassigned = byStatus(inProgram.filter((o) => !o.instructor_id))
    if (unassigned) return unassigned
    const any = byStatus(inProgram)
    if (any) return any
    // A programme was chosen but has no offering yet: create one below.
    return undefined
  }
  return byStatus(offerings)
}

export async function runAssignCourseInstructor(
  formData: FormData,
  deps: CourseMutationDeps = {},
): Promise<CourseMutationResult> {
  const authz = await authorizeAdminCaller(deps.loadSession, { section: "courses", level: "manage" })
  if (!authz.ok) {
    return { ok: false, code: "forbidden", message: authz.message }
  }

  const code = str(formData, "code").trim().toUpperCase()
  const instructorUserId = str(formData, "instructorUserId").trim()
  const semesterId = str(formData, "semesterId").trim()
  const programId = str(formData, "programId").trim()

  if (!code || !COURSE_CODE_RE.test(code)) {
    return {
      ok: false,
      code: "validation",
      message: "A valid course code is required.",
    }
  }
  if (!instructorUserId) {
    return {
      ok: false,
      code: "validation",
      message: "Select an instructor to assign.",
    }
  }

  try {
    const supabase = await resolveClient(deps)
    const { data: course, error: courseError } = await supabase
      .from("courses")
      .select("id, code")
      .eq("code", code)
      .maybeSingle()

    if (courseError) return mapWriteError(courseError)
    if (!course) {
      return { ok: false, code: "not_found", message: "Course not found." }
    }

    const { data: offerings, error: offeringLookupError } = await supabase
      .from("course_offerings")
      .select("id, status, program_id, semester_id, instructor_id")
      .eq("course_id", course.id)

    if (offeringLookupError) return mapWriteError(offeringLookupError, "offering")

    const primary = pickOfferingForAssignment(offerings ?? [], programId, semesterId)

    if (primary) {
      const { error } = await supabase
        .from("course_offerings")
        .update({ instructor_id: instructorUserId })
        .eq("id", primary.id)
      if (error) return mapWriteError(error, "offering")
      return {
        ok: true,
        code,
        message: `Instructor assigned to ${code}.`,
      }
    }

    if (!semesterId) {
      return {
        ok: false,
        code: "validation",
        message: "Select a semester to create the first course offering.",
      }
    }
    if (!programId) {
      return {
        ok: false,
        code: "validation",
        message: "Select a program to create the first course offering.",
      }
    }

    const { data: offering, error: insertError } = await supabase
      .from("course_offerings")
      .insert({
        course_id: course.id,
        program_id: programId,
        semester_id: semesterId,
        instructor_id: instructorUserId,
        status: "active",
      })
      .select("id")
      .maybeSingle()
    if (insertError) return mapWriteError(insertError, "offering")

    let message = `Instructor assigned to ${code}.`
    if (offering?.id) {
      const courseSync = await syncNewOfferingEnrollments(
        supabase,
        String(offering.id),
        deps,
      )
      message = appendOfferingSyncMessage(message, courseSync)
    }

    return {
      ok: true,
      code,
      message,
    }
  } catch {
    return {
      ok: false,
      code: "db_error",
      message: "The instructor could not be assigned. Please try again.",
    }
  }
}
