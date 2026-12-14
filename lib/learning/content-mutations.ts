/**
 * Server-only learning content create/update (session client + RLS).
 * Admin or instructor may call; instructors are limited by assigned-course policies.
 * Never import from Client Components. Never use service_role.
 */

import type { SupabaseClient } from "@supabase/supabase-js"

import {
  deriveLessonTypeFromMaterialTypes,
  normalizeMaterialSources,
  parseDbLessonType,
  parseDbMaterialType,
  parsePositiveInt,
  SORT_ORDER_SWAP_TEMP,
  trimOrNull,
  validateMaterialSources,
} from "@/lib/learning/content-shared"
import {
  authorizeContentManagerCaller,
  type SessionLoader,
} from "@/lib/provisioning/authorize"
import { PPC_STORAGE_BUCKET } from "@/lib/assignments/storage-config"
import {
  buildMaterialFilePath,
  contentTypeForMaterialFile,
  toMaterialStorageRef,
  validateMaterialFile,
} from "@/lib/learning/material-files"
import { createClient } from "@/lib/supabase/server"

/** Empty means "not sent": keep the stored value (or use the default on create). */
function optionalOrder(raw: string): { sent: false } | { sent: true; value: number | null } {
  if (!raw.trim()) return { sent: false }
  return { sent: true, value: parsePositiveInt(raw) }
}

/**
 * Keeps lessons.lesson_type in step with the content actually attached, so authors
 * never pick a label by hand. Best effort: a failure here never fails the save.
 */
async function syncLessonType(client: SupabaseClient, lessonId: string): Promise<void> {
  try {
    const { data } = await client.from("lesson_materials").select("material_type").eq("lesson_id", lessonId)
    if (!data) return
    const type = deriveLessonTypeFromMaterialTypes(
      data.map((row) => String((row as Record<string, unknown>).material_type)) as Parameters<
        typeof deriveLessonTypeFromMaterialTypes
      >[0],
    )
    await client.from("lessons").update({ lesson_type: type }).eq("id", lessonId)
  } catch {
    // ignore
  }
}

async function lessonContentCount(client: SupabaseClient, lessonId: string): Promise<number | null> {
  const { count, error } = await client
    .from("lesson_materials")
    .select("id", { count: "exact", head: true })
    .eq("lesson_id", lessonId)
  if (error) return null
  return count ?? 0
}

const PUBLISH_EMPTY_MESSAGE =
  "Add at least one piece of content (video, reading, PDF or link) before publishing this lesson."

export type ContentMutationCode =
  | "forbidden"
  | "validation"
  | "not_found"
  | "duplicate"
  | "db_error"
  | "privilege"

export type ContentMutationResult =
  | { ok: true; message: string; id?: string }
  | { ok: false; code: ContentMutationCode; message: string }

export type ContentMutationDeps = {
  loadSession?: SessionLoader
  createSessionClient?: () => Promise<SupabaseClient>
}

function str(formData: FormData, key: string): string {
  const value = formData.get(key)
  return typeof value === "string" ? value : ""
}

async function resolveClient(
  deps: ContentMutationDeps,
): Promise<SupabaseClient> {
  if (deps.createSessionClient) return deps.createSessionClient()
  return createClient()
}

function mapWriteError(
  error: { code?: string; message?: string },
  entity: string,
): ContentMutationResult {
  const pg = error.code ?? ""
  const msg = (error.message ?? "").toLowerCase()
  if (pg === "23505" || msg.includes("duplicate") || msg.includes("unique")) {
    return {
      ok: false,
      code: "duplicate",
      message: `That sort order is already used for this ${entity}. Choose a different order.`,
    }
  }
  if (pg === "23514" || msg.includes("check constraint")) {
    return {
      ok: false,
      code: "validation",
      message:
        error.message?.includes("lesson_materials")
          ? "Material fields do not satisfy the database rules for this material type."
          : "The submitted values are not valid for this content type.",
    }
  }
  if (pg === "23503" || msg.includes("foreign key")) {
    return {
      ok: false,
      code: "validation",
      message: "A related course, module, or lesson could not be found.",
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
        "You do not have permission to change this course content. Confirm you are an admin or the assigned instructor, and that content write grants are applied.",
    }
  }
  return {
    ok: false,
    code: "db_error",
    message: `The ${entity} could not be saved. Please try again.`,
  }
}

async function authorize(
  deps: ContentMutationDeps,
): Promise<ContentMutationResult | null> {
  const auth = await authorizeContentManagerCaller(deps.loadSession)
  if (!auth.ok) {
    return { ok: false, code: "forbidden", message: auth.message }
  }
  return null
}

async function nextSortOrder(
  client: SupabaseClient,
  table: "course_modules" | "lessons" | "lesson_materials",
  parentColumn: "course_id" | "module_id" | "lesson_id",
  parentId: string,
): Promise<number> {
  const { data } = await client
    .from(table)
    .select("sort_order")
    .eq(parentColumn, parentId)
    .order("sort_order", { ascending: false })
    .limit(1)
  const top = Array.isArray(data) && data[0] ? Number(data[0].sort_order) : 0
  return Number.isFinite(top) && top > 0 ? top + 1 : 1
}

async function swapSortOrders(
  client: SupabaseClient,
  table: "course_modules" | "lessons" | "lesson_materials",
  a: { id: string; sortOrder: number },
  b: { id: string; sortOrder: number },
): Promise<ContentMutationResult | null> {
  const temp = SORT_ORDER_SWAP_TEMP + a.sortOrder
  const step1 = await client
    .from(table)
    .update({ sort_order: temp })
    .eq("id", a.id)
  if (step1.error) return mapWriteError(step1.error, "item")

  const step2 = await client
    .from(table)
    .update({ sort_order: a.sortOrder })
    .eq("id", b.id)
  if (step2.error) return mapWriteError(step2.error, "item")

  const step3 = await client
    .from(table)
    .update({ sort_order: b.sortOrder })
    .eq("id", a.id)
  if (step3.error) return mapWriteError(step3.error, "item")

  return null
}

// ---------------------------------------------------------------------------
// Modules
// ---------------------------------------------------------------------------

export async function runCreateModule(
  formData: FormData,
  deps: ContentMutationDeps = {},
): Promise<ContentMutationResult> {
  const denied = await authorize(deps)
  if (denied) return denied

  const courseId = str(formData, "courseId").trim()
  const title = str(formData, "title").trim()
  const description = trimOrNull(str(formData, "description"))
  const sortRaw = str(formData, "sortOrder")

  if (!courseId) {
    return { ok: false, code: "validation", message: "Course id is required." }
  }
  if (title.length < 2) {
    return { ok: false, code: "validation", message: "Module title is required." }
  }

  const client = await resolveClient(deps)
  const sortOrder =
    parsePositiveInt(sortRaw) ??
    (await nextSortOrder(client, "course_modules", "course_id", courseId))

  const { data, error } = await client
    .from("course_modules")
    .insert({
      course_id: courseId,
      title,
      description,
      sort_order: sortOrder,
    })
    .select("id")
    .maybeSingle()

  if (error) return mapWriteError(error, "module")
  if (!data?.id) {
    return {
      ok: false,
      code: "privilege",
      message:
        "The module was not created. You may not be authorized to manage this course.",
    }
  }
  return { ok: true, message: "Module created.", id: String(data.id) }
}

export async function runUpdateModule(
  formData: FormData,
  deps: ContentMutationDeps = {},
): Promise<ContentMutationResult> {
  const denied = await authorize(deps)
  if (denied) return denied

  const moduleId = str(formData, "moduleId").trim()
  const title = str(formData, "title").trim()
  const description = trimOrNull(str(formData, "description"))
  const order = optionalOrder(str(formData, "sortOrder"))

  if (!moduleId) {
    return { ok: false, code: "validation", message: "Module id is required." }
  }
  if (title.length < 2) {
    return { ok: false, code: "validation", message: "Module title is required." }
  }
  if (order.sent && order.value == null) {
    return {
      ok: false,
      code: "validation",
      message: "Module order must be a positive whole number.",
    }
  }

  const client = await resolveClient(deps)
  const { data, error, count } = await client
    .from("course_modules")
    .update(
      {
        title,
        description,
        ...(order.sent ? { sort_order: order.value } : {}),
      },
      { count: "exact" },
    )
    .eq("id", moduleId)
    .select("id")

  if (error) return mapWriteError(error, "module")
  if (!data?.length && (count ?? 0) === 0) {
    return {
      ok: false,
      code: "not_found",
      message: "Module not found or you are not authorized to edit it.",
    }
  }
  return { ok: true, message: "Module updated.", id: moduleId }
}

export async function runReorderModule(
  formData: FormData,
  deps: ContentMutationDeps = {},
): Promise<ContentMutationResult> {
  const denied = await authorize(deps)
  if (denied) return denied

  const moduleId = str(formData, "moduleId").trim()
  const direction = str(formData, "direction").trim().toLowerCase()
  if (!moduleId || (direction !== "up" && direction !== "down")) {
    return { ok: false, code: "validation", message: "Invalid reorder request." }
  }

  const client = await resolveClient(deps)
  const { data: current, error: curErr } = await client
    .from("course_modules")
    .select("id, course_id, sort_order")
    .eq("id", moduleId)
    .maybeSingle()

  if (curErr || !current) {
    return {
      ok: false,
      code: "not_found",
      message: "Module not found or you are not authorized to edit it.",
    }
  }

  const { data: siblings } = await client
    .from("course_modules")
    .select("id, sort_order")
    .eq("course_id", current.course_id)
    .order("sort_order", { ascending: true })

  const list = siblings ?? []
  const index = list.findIndex((row) => row.id === moduleId)
  if (index < 0) {
    return { ok: false, code: "not_found", message: "Module not found." }
  }
  const swapWith = direction === "up" ? list[index - 1] : list[index + 1]
  if (!swapWith) {
    return { ok: true, message: "Module order unchanged." }
  }

  const swapErr = await swapSortOrders(
    client,
    "course_modules",
    { id: moduleId, sortOrder: Number(current.sort_order) },
    { id: String(swapWith.id), sortOrder: Number(swapWith.sort_order) },
  )
  if (swapErr) return swapErr
  return { ok: true, message: "Module order updated.", id: moduleId }
}

// ---------------------------------------------------------------------------
// Lessons
// ---------------------------------------------------------------------------

export async function runCreateLesson(
  formData: FormData,
  deps: ContentMutationDeps = {},
): Promise<ContentMutationResult> {
  const denied = await authorize(deps)
  if (denied) return denied

  const moduleId = str(formData, "moduleId").trim()
  const title = str(formData, "title").trim()
  const description = trimOrNull(str(formData, "description"))
  // Not sent: start as "mixed"; it follows the attached content from then on.
  const lessonTypeRaw = str(formData, "lessonType").trim()
  const lessonType = lessonTypeRaw ? parseDbLessonType(lessonTypeRaw) : "mixed"
  const publishedRaw = str(formData, "isPublished").trim().toLowerCase()
  const isPublished =
    publishedRaw === "true" ||
    publishedRaw === "1" ||
    publishedRaw === "published"

  if (!moduleId) {
    return { ok: false, code: "validation", message: "Module is required." }
  }
  if (isPublished) {
    // A new lesson has no content yet; publishing it would show students an empty page.
    return { ok: false, code: "validation", message: PUBLISH_EMPTY_MESSAGE }
  }
  if (title.length < 2) {
    return { ok: false, code: "validation", message: "Lesson title is required." }
  }
  if (!lessonType) {
    return {
      ok: false,
      code: "validation",
      message: "Lesson type must be video, pdf, written, or mixed.",
    }
  }

  const client = await resolveClient(deps)
  const sortOrder =
    parsePositiveInt(str(formData, "sortOrder")) ??
    (await nextSortOrder(client, "lessons", "module_id", moduleId))

  const { data, error } = await client
    .from("lessons")
    .insert({
      module_id: moduleId,
      title,
      description,
      lesson_type: lessonType,
      sort_order: sortOrder,
      is_published: isPublished,
    })
    .select("id")
    .maybeSingle()

  if (error) return mapWriteError(error, "lesson")
  if (!data?.id) {
    return {
      ok: false,
      code: "privilege",
      message:
        "The lesson was not created. You may not be authorized to manage this course.",
    }
  }
  return { ok: true, message: "Lesson created.", id: String(data.id) }
}

export async function runUpdateLesson(
  formData: FormData,
  deps: ContentMutationDeps = {},
): Promise<ContentMutationResult> {
  const denied = await authorize(deps)
  if (denied) return denied

  const lessonId = str(formData, "lessonId").trim()
  const title = str(formData, "title").trim()
  const description = trimOrNull(str(formData, "description"))
  const lessonTypeRaw = str(formData, "lessonType").trim()
  const lessonType = lessonTypeRaw ? parseDbLessonType(lessonTypeRaw) : undefined
  const order = optionalOrder(str(formData, "sortOrder"))
  const publishSent = formData.has("isPublished")
  const publishedRaw = str(formData, "isPublished").trim().toLowerCase()
  const isPublished =
    publishedRaw === "true" ||
    publishedRaw === "1" ||
    publishedRaw === "published"

  if (!lessonId) {
    return { ok: false, code: "validation", message: "Lesson id is required." }
  }
  if (title.length < 2) {
    return { ok: false, code: "validation", message: "Lesson title is required." }
  }
  if (lessonType === null) {
    return {
      ok: false,
      code: "validation",
      message: "Lesson type must be video, pdf, written, or mixed.",
    }
  }
  if (order.sent && order.value == null) {
    return {
      ok: false,
      code: "validation",
      message: "Lesson order must be a positive whole number.",
    }
  }

  const client = await resolveClient(deps)
  const { data, error } = await client
    .from("lessons")
    .update({
      title,
      description,
      ...(lessonType ? { lesson_type: lessonType } : {}),
      ...(order.sent ? { sort_order: order.value } : {}),
      ...(publishSent ? { is_published: isPublished } : {}),
    })
    .eq("id", lessonId)
    .select("id")

  if (error) return mapWriteError(error, "lesson")
  if (!data?.length) {
    return {
      ok: false,
      code: "not_found",
      message: "Lesson not found or you are not authorized to edit it.",
    }
  }
  return { ok: true, message: "Lesson updated.", id: lessonId }
}

export async function runSetLessonPublished(
  formData: FormData,
  deps: ContentMutationDeps = {},
): Promise<ContentMutationResult> {
  const denied = await authorize(deps)
  if (denied) return denied

  const lessonId = str(formData, "lessonId").trim()
  const publishedRaw = str(formData, "isPublished").trim().toLowerCase()
  const isPublished =
    publishedRaw === "true" ||
    publishedRaw === "1" ||
    publishedRaw === "published"

  if (!lessonId) {
    return { ok: false, code: "validation", message: "Lesson id is required." }
  }

  const client = await resolveClient(deps)
  if (isPublished && (await lessonContentCount(client, lessonId)) === 0) {
    return { ok: false, code: "validation", message: PUBLISH_EMPTY_MESSAGE }
  }
  const { data, error } = await client
    .from("lessons")
    .update({ is_published: isPublished })
    .eq("id", lessonId)
    .select("id")

  if (error) return mapWriteError(error, "lesson")
  if (!data?.length) {
    return {
      ok: false,
      code: "not_found",
      message: "Lesson not found or you are not authorized to edit it.",
    }
  }
  return {
    ok: true,
    message: isPublished ? "Lesson published." : "Lesson unpublished.",
    id: lessonId,
  }
}

export async function runReorderLesson(
  formData: FormData,
  deps: ContentMutationDeps = {},
): Promise<ContentMutationResult> {
  const denied = await authorize(deps)
  if (denied) return denied

  const lessonId = str(formData, "lessonId").trim()
  const direction = str(formData, "direction").trim().toLowerCase()
  if (!lessonId || (direction !== "up" && direction !== "down")) {
    return { ok: false, code: "validation", message: "Invalid reorder request." }
  }

  const client = await resolveClient(deps)
  const { data: current, error: curErr } = await client
    .from("lessons")
    .select("id, module_id, sort_order")
    .eq("id", lessonId)
    .maybeSingle()

  if (curErr || !current) {
    return {
      ok: false,
      code: "not_found",
      message: "Lesson not found or you are not authorized to edit it.",
    }
  }

  const { data: siblings } = await client
    .from("lessons")
    .select("id, sort_order")
    .eq("module_id", current.module_id)
    .order("sort_order", { ascending: true })

  const list = siblings ?? []
  const index = list.findIndex((row) => row.id === lessonId)
  const swapWith = direction === "up" ? list[index - 1] : list[index + 1]
  if (!swapWith) {
    return { ok: true, message: "Lesson order unchanged." }
  }

  const swapErr = await swapSortOrders(
    client,
    "lessons",
    { id: lessonId, sortOrder: Number(current.sort_order) },
    { id: String(swapWith.id), sortOrder: Number(swapWith.sort_order) },
  )
  if (swapErr) return swapErr
  return { ok: true, message: "Lesson order updated.", id: lessonId }
}

// ---------------------------------------------------------------------------
// Materials
// ---------------------------------------------------------------------------

export async function runCreateMaterial(
  formData: FormData,
  deps: ContentMutationDeps = {},
): Promise<ContentMutationResult> {
  const denied = await authorize(deps)
  if (denied) return denied

  const lessonId = str(formData, "lessonId").trim()
  const title = str(formData, "title").trim()
  const materialType = parseDbMaterialType(str(formData, "materialType"))
  const isRequired =
    str(formData, "isRequired").trim().toLowerCase() === "true" ||
    str(formData, "isRequired").trim() === "1" ||
    str(formData, "isRequired").trim().toLowerCase() === "on"

  if (!lessonId) {
    return { ok: false, code: "validation", message: "Lesson is required." }
  }
  if (title.length < 2) {
    return {
      ok: false,
      code: "validation",
      message: "Content title is required.",
    }
  }
  if (!materialType) {
    return {
      ok: false,
      code: "validation",
      message: "Select a valid content type.",
    }
  }
  const sources = normalizeMaterialSources({
    materialType,
    fileUrl: trimOrNull(str(formData, "fileUrl")),
    externalUrl: trimOrNull(str(formData, "externalUrl")),
    content: trimOrNull(str(formData, "content")),
  })
  const sourceError = validateMaterialSources({
    materialType,
    ...sources,
  })
  if (sourceError) {
    return { ok: false, code: "validation", message: sourceError }
  }

  const client = await resolveClient(deps)
  const sortOrder =
    parsePositiveInt(str(formData, "sortOrder")) ??
    (await nextSortOrder(client, "lesson_materials", "lesson_id", lessonId))

  const { data, error } = await client
    .from("lesson_materials")
    .insert({
      lesson_id: lessonId,
      title,
      material_type: materialType,
      file_url: sources.fileUrl,
      external_url: sources.externalUrl,
      content: sources.content,
      sort_order: sortOrder,
      is_required: isRequired,
    })
    .select("id")
    .maybeSingle()

  if (error) return mapWriteError(error, "material")
  if (!data?.id) {
    return {
      ok: false,
      code: "privilege",
      message:
        "The content was not created. You may not be authorized to manage this course.",
    }
  }
  await syncLessonType(client, lessonId)
  return { ok: true, message: "Content added.", id: String(data.id) }
}

export async function runUpdateMaterial(
  formData: FormData,
  deps: ContentMutationDeps = {},
): Promise<ContentMutationResult> {
  const denied = await authorize(deps)
  if (denied) return denied

  const materialId = str(formData, "materialId").trim()
  const title = str(formData, "title").trim()
  const materialType = parseDbMaterialType(str(formData, "materialType"))
  const order = optionalOrder(str(formData, "sortOrder"))
  const isRequired =
    str(formData, "isRequired").trim().toLowerCase() === "true" ||
    str(formData, "isRequired").trim() === "1" ||
    str(formData, "isRequired").trim().toLowerCase() === "on"

  if (!materialId) {
    return { ok: false, code: "validation", message: "Content id is required." }
  }
  if (title.length < 2) {
    return {
      ok: false,
      code: "validation",
      message: "Content title is required.",
    }
  }
  if (!materialType) {
    return {
      ok: false,
      code: "validation",
      message: "Select a valid content type.",
    }
  }
  if (order.sent && order.value == null) {
    return {
      ok: false,
      code: "validation",
      message: "Content order must be a positive whole number.",
    }
  }
  const sources = normalizeMaterialSources({
    materialType,
    fileUrl: trimOrNull(str(formData, "fileUrl")),
    externalUrl: trimOrNull(str(formData, "externalUrl")),
    content: trimOrNull(str(formData, "content")),
  })
  const sourceError = validateMaterialSources({
    materialType,
    ...sources,
  })
  if (sourceError) {
    return { ok: false, code: "validation", message: sourceError }
  }

  const client = await resolveClient(deps)
  const { data, error } = await client
    .from("lesson_materials")
    .update({
      title,
      material_type: materialType,
      file_url: sources.fileUrl,
      external_url: sources.externalUrl,
      content: sources.content,
      ...(order.sent ? { sort_order: order.value } : {}),
      is_required: isRequired,
    })
    .eq("id", materialId)
    .select("id, lesson_id")

  if (error) return mapWriteError(error, "material")
  if (!data?.length) {
    return {
      ok: false,
      code: "not_found",
      message: "Content not found or you are not authorized to edit it.",
    }
  }
  const parentLessonId = String((data[0] as Record<string, unknown>).lesson_id ?? "")
  if (parentLessonId) await syncLessonType(client, parentLessonId)
  return { ok: true, message: "Content updated.", id: materialId }
}

export async function runReorderMaterial(
  formData: FormData,
  deps: ContentMutationDeps = {},
): Promise<ContentMutationResult> {
  const denied = await authorize(deps)
  if (denied) return denied

  const materialId = str(formData, "materialId").trim()
  const direction = str(formData, "direction").trim().toLowerCase()
  if (!materialId || (direction !== "up" && direction !== "down")) {
    return { ok: false, code: "validation", message: "Invalid reorder request." }
  }

  const client = await resolveClient(deps)
  const { data: current, error: curErr } = await client
    .from("lesson_materials")
    .select("id, lesson_id, sort_order")
    .eq("id", materialId)
    .maybeSingle()

  if (curErr || !current) {
    return {
      ok: false,
      code: "not_found",
      message: "Material not found or you are not authorized to edit it.",
    }
  }

  const { data: siblings } = await client
    .from("lesson_materials")
    .select("id, sort_order")
    .eq("lesson_id", current.lesson_id)
    .order("sort_order", { ascending: true })

  const list = siblings ?? []
  const index = list.findIndex((row) => row.id === materialId)
  const swapWith = direction === "up" ? list[index - 1] : list[index + 1]
  if (!swapWith) {
    return { ok: true, message: "Material order unchanged." }
  }

  const swapErr = await swapSortOrders(
    client,
    "lesson_materials",
    { id: materialId, sortOrder: Number(current.sort_order) },
    { id: String(swapWith.id), sortOrder: Number(swapWith.sort_order) },
  )
  if (swapErr) return swapErr
  return { ok: true, message: "Material order updated.", id: materialId }
}

export type MaterialUploadTicket =
  | { ok: true; fileRef: string; signedUrl: string; contentType: string }
  | { ok: false; code: ContentMutationCode; message: string }

/**
 * Gives the signed-in admin / assigned instructor a one-time signed upload URL for a
 * lesson file, so the browser can upload straight to private storage and show progress.
 * Storage RLS (learning_materials_storage_insert_staff) decides whether the upload URL
 * is issued; the lesson lookup runs under the caller's RLS too.
 */
export async function runPrepareMaterialUpload(
  formData: FormData,
  deps: ContentMutationDeps = {},
): Promise<MaterialUploadTicket> {
  const denied = await authorize(deps)
  if (denied && !denied.ok) return denied

  const lessonId = str(formData, "lessonId").trim()
  const fileName = str(formData, "fileName").trim()
  const fileSize = Number(str(formData, "fileSize"))
  const fileType = str(formData, "fileType").trim()

  if (!lessonId) return { ok: false, code: "validation", message: "Lesson is required." }
  const fileError = validateMaterialFile({ name: fileName, size: Number.isFinite(fileSize) ? fileSize : 0, type: fileType })
  if (fileError) return { ok: false, code: "validation", message: fileError }

  const client = await resolveClient(deps)
  const { data: lesson, error: lessonError } = await client
    .from("lessons")
    .select("id, course_modules ( course_id )")
    .eq("id", lessonId)
    .maybeSingle()
  const parent = lesson
    ? ((Array.isArray(lesson.course_modules) ? lesson.course_modules[0] : lesson.course_modules) as
        | { course_id?: unknown }
        | null)
    : null
  const courseId = parent?.course_id ? String(parent.course_id) : ""
  if (lessonError || !courseId) {
    return {
      ok: false,
      code: "not_found",
      message: "Lesson not found, or you are not authorized to add files to this course.",
    }
  }

  let path: string
  try {
    path = buildMaterialFilePath(courseId, lessonId, fileName)
  } catch {
    return { ok: false, code: "validation", message: "Could not prepare a storage location for this file." }
  }

  const { data, error } = await client.storage.from(PPC_STORAGE_BUCKET).createSignedUploadUrl(path)
  if (error || !data?.signedUrl) {
    return {
      ok: false,
      code: "privilege",
      message: "The file could not be uploaded. You may not be allowed to add files to this course.",
    }
  }
  return {
    ok: true,
    fileRef: toMaterialStorageRef(path),
    signedUrl: data.signedUrl,
    contentType: contentTypeForMaterialFile(fileName),
  }
}
