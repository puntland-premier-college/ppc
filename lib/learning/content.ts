/**
 * Server-only learning content reads (session client + RLS).
 * Never import from Client Components. Never use service_role.
 */

import { PPC_STORAGE_BUCKET } from "@/lib/assignments/storage-config"
import { summarizeLearningContent } from "@/lib/learning/content-shared"
import { parseMaterialStorageRef } from "@/lib/learning/material-files"
import { createClient } from "@/lib/supabase/server"
import type {
  DbLessonType,
  DbMaterialType,
  LearningLesson,
  LearningMaterial,
  LearningModule,
} from "@/types"

export { summarizeLearningContent }

const MATERIAL_SIGNED_URL_SECONDS = 3600

export type CourseLearningContentResult =
  | { ok: true; modules: LearningModule[] }
  | { ok: false; message: string }

function firstObj<T>(value: T | T[] | null | undefined): T | null {
  if (!value) return null
  return Array.isArray(value) ? (value[0] ?? null) : value
}

function mapMaterial(row: Record<string, unknown>): LearningMaterial | null {
  const id = String(row.id ?? "")
  const lessonId = String(row.lesson_id ?? "")
  if (!id || !lessonId) return null
  return {
    id,
    lessonId,
    title: String(row.title ?? ""),
    materialType: String(row.material_type ?? "text") as DbMaterialType,
    fileUrl: row.file_url == null ? null : String(row.file_url),
    externalUrl: row.external_url == null ? null : String(row.external_url),
    content: row.content == null ? null : String(row.content),
    sortOrder: Number(row.sort_order ?? 1),
    isRequired: Boolean(row.is_required),
    updatedAt: String(row.updated_at ?? ""),
  }
}

function mapLesson(row: Record<string, unknown>): LearningLesson | null {
  const id = String(row.id ?? "")
  const moduleId = String(row.module_id ?? "")
  if (!id || !moduleId) return null
  const materialRows = Array.isArray(row.lesson_materials)
    ? (row.lesson_materials as Record<string, unknown>[])
    : []
  const materials = materialRows
    .map(mapMaterial)
    .filter((m): m is LearningMaterial => m !== null)
    .sort((a, b) => a.sortOrder - b.sortOrder)

  return {
    id,
    moduleId,
    title: String(row.title ?? ""),
    lessonType: String(row.lesson_type ?? "written") as DbLessonType,
    description: row.description == null ? null : String(row.description),
    sortOrder: Number(row.sort_order ?? 1),
    isPublished: Boolean(row.is_published),
    updatedAt: String(row.updated_at ?? ""),
    materials,
  }
}

function mapModule(row: Record<string, unknown>): LearningModule | null {
  const id = String(row.id ?? "")
  const courseId = String(row.course_id ?? "")
  if (!id || !courseId) return null
  const lessonRows = Array.isArray(row.lessons)
    ? (row.lessons as Record<string, unknown>[])
    : []
  const lessons = lessonRows
    .map(mapLesson)
    .filter((l): l is LearningLesson => l !== null)
    .sort((a, b) => a.sortOrder - b.sortOrder)

  return {
    id,
    courseId,
    title: String(row.title ?? ""),
    description: row.description == null ? null : String(row.description),
    sortOrder: Number(row.sort_order ?? 1),
    updatedAt: String(row.updated_at ?? ""),
    lessons,
  }
}

const CONTENT_SELECT = `
  id,
  course_id,
  title,
  description,
  sort_order,
  updated_at,
  lessons (
    id,
    module_id,
    title,
    lesson_type,
    description,
    sort_order,
    is_published,
    updated_at,
    lesson_materials (
      id,
      lesson_id,
      title,
      material_type,
      file_url,
      external_url,
      content,
      sort_order,
      is_required,
      updated_at
    )
  )
`

/**
 * Adds a one-hour signed link to every uploaded lesson file the caller may read
 * (storage RLS decides). Files that cannot be signed keep fileSignedUrl null.
 */
async function signUploadedMaterialFiles(
  supabase: Awaited<ReturnType<typeof createClient>>,
  modules: LearningModule[],
): Promise<void> {
  const materials = modules.flatMap((m) => m.lessons.flatMap((l) => l.materials))
  const paths = [
    ...new Set(materials.map((m) => parseMaterialStorageRef(m.fileUrl)).filter((p): p is string => Boolean(p))),
  ]
  if (!paths.length) return
  const signed = new Map<string, string>()
  try {
    const { data } = await supabase.storage
      .from(PPC_STORAGE_BUCKET)
      .createSignedUrls(paths, MATERIAL_SIGNED_URL_SECONDS)
    for (const item of data ?? []) {
      if (item.path && item.signedUrl && !item.error) signed.set(item.path, item.signedUrl)
    }
  } catch {
    // Leave links unsigned; the page shows the file as unavailable.
  }
  for (const material of materials) {
    const path = parseMaterialStorageRef(material.fileUrl)
    if (path) material.fileSignedUrl = signed.get(path) ?? null
  }
}

/**
 * Loads modules → lessons → materials for a course the caller can see under RLS.
 * Does not fall back to mock data.
 */
export async function loadCourseLearningContent(
  courseId: string,
): Promise<CourseLearningContentResult> {
  const id = courseId.trim()
  if (!id) {
    return { ok: false, message: "Course id is required." }
  }

  try {
    const supabase = await createClient()
    const { data, error } = await supabase
      .from("course_modules")
      .select(CONTENT_SELECT)
      .eq("course_id", id)
      .order("sort_order", { ascending: true })

    if (error) {
      return {
        ok: false,
        message:
          "Course content could not be loaded. Confirm you are signed in and authorized for this course.",
      }
    }

    const modules = (data ?? [])
      .map((row) => mapModule(row as Record<string, unknown>))
      .filter((m): m is LearningModule => m !== null)
      .sort((a, b) => a.sortOrder - b.sortOrder)

    await signUploadedMaterialFiles(supabase, modules)
    return { ok: true, modules }
  } catch {
    return { ok: false, message: "Course content could not be loaded." }
  }
}

/** Resolves a course uuid from catalog code under RLS. */
export async function resolveCourseIdByCode(
  courseCode: string,
): Promise<{ ok: true; id: string; code: string; title: string } | { ok: false; notFound?: true; message?: string }> {
  const code = courseCode.trim().toUpperCase()
  if (!code) return { ok: false, notFound: true }

  try {
    const supabase = await createClient()
    const { data, error } = await supabase
      .from("courses")
      .select("id, code, title")
      .eq("code", code)
      .maybeSingle()

    if (error) {
      return { ok: false, message: "Course could not be loaded." }
    }
    if (!data) return { ok: false, notFound: true }
    return {
      ok: true,
      id: String(data.id),
      code: String(data.code),
      title: String(data.title),
    }
  } catch {
    return { ok: false, message: "Course could not be loaded." }
  }
}

/** Exported for tests — maps a raw module row. */
export function mapLearningModuleRow(row: Record<string, unknown>): LearningModule | null {
  return mapModule(row)
}

export function mapLearningLessonRow(row: Record<string, unknown>): LearningLesson | null {
  return mapLesson(row)
}

export { firstObj }
