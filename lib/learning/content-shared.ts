/**
 * Shared learning-content helpers (modules / lessons / materials).
 * Aligns UI labels with public.course_modules, public.lessons, public.lesson_materials.
 * Safe for Client Components (no server imports).
 *
 * LMS model: Course → Modules → Lessons → content items (lesson_materials).
 * A lesson may hold zero or more content items of any supported types.
 */

import { parseSafeHttpUrl } from "@/lib/learning/external-video"
import { parseMaterialStorageRef } from "@/lib/learning/material-files"
import type { DbLessonType, DbMaterialType, LearningModule } from "@/types"

export const DB_LESSON_TYPES: DbLessonType[] = ["video", "pdf", "written", "mixed"]

export const DB_MATERIAL_TYPES: DbMaterialType[] = [
  "video",
  "pdf",
  "document",
  "file",
  "external_link",
  "text",
]

/** Preferred content-type order in Add Content UI. */
export const CONTENT_TYPE_OPTIONS: DbMaterialType[] = [
  "video",
  "text",
  "pdf",
  "document",
  "file",
  "external_link",
]

export type MaterialSourceMode = "video" | "text" | "file" | "external_link"

export function lessonTypeLabel(type: DbLessonType): string {
  switch (type) {
    case "video":
      return "Video"
    case "pdf":
      return "PDF"
    case "written":
      return "Written"
    case "mixed":
      return "Mixed"
    default:
      return type
  }
}

export function materialTypeLabel(type: DbMaterialType): string {
  switch (type) {
    case "video":
      return "Video"
    case "pdf":
      return "PDF"
    case "document":
      return "Document"
    case "file":
      return "File"
    case "external_link":
      return "External link"
    case "text":
      return "Reading / text"
    default:
      return type
  }
}

/** Which source fields matter for a content item type. */
export function materialSourceMode(type: DbMaterialType): MaterialSourceMode {
  if (type === "text") return "text"
  if (type === "external_link") return "external_link"
  if (type === "video") return "video"
  return "file"
}

/**
 * Clears irrelevant source fields so leftover form values cannot fail DB CHECKs
 * or imply unused sources were saved.
 */
export function normalizeMaterialSources(input: {
  materialType: DbMaterialType
  fileUrl: string | null
  externalUrl: string | null
  content: string | null
}): {
  fileUrl: string | null
  externalUrl: string | null
  content: string | null
} {
  const mode = materialSourceMode(input.materialType)
  if (mode === "text") {
    return { fileUrl: null, externalUrl: null, content: input.content }
  }
  if (mode === "external_link") {
    return { fileUrl: null, externalUrl: input.externalUrl, content: null }
  }
  if (mode === "file") {
    return { fileUrl: input.fileUrl, externalUrl: null, content: null }
  }
  // video: file URL and/or external URL allowed by schema; drop text body.
  return {
    fileUrl: input.fileUrl,
    externalUrl: input.externalUrl,
    content: null,
  }
}

/**
 * Soft catalog label from attached content types. Used for display hints only;
 * does not rewrite stored lesson_type without an explicit save.
 */
export function deriveLessonTypeFromMaterialTypes(
  types: readonly DbMaterialType[],
): DbLessonType {
  const unique = [...new Set(types)]
  if (unique.length === 0) return "mixed"
  if (unique.length > 1) return "mixed"
  const only = unique[0]
  if (only === "video") return "video"
  if (only === "pdf" || only === "document" || only === "file") return "pdf"
  if (only === "text") return "written"
  return "mixed"
}

export function parseDbLessonType(raw: string): DbLessonType | null {
  const n = raw.trim().toLowerCase().replace(/\s+/g, "_")
  if (n === "video" || n === "video_lesson") return "video"
  if (n === "pdf" || n === "pdf_document") return "pdf"
  if (n === "written" || n === "written_lesson") return "written"
  if (n === "mixed") return "mixed"
  return null
}

export function parseDbMaterialType(raw: string): DbMaterialType | null {
  const n = raw.trim().toLowerCase().replace(/\s+/g, "_")
  if (
    n === "video" ||
    n === "pdf" ||
    n === "document" ||
    n === "file" ||
    n === "external_link" ||
    n === "text"
  ) {
    return n
  }
  if (n === "external" || n === "link" || n === "url") return "external_link"
  return null
}

export function parsePositiveInt(raw: string, fallback?: number): number | null {
  const t = raw.trim()
  if (!t) return fallback ?? null
  const n = Number(t)
  if (!Number.isInteger(n) || n < 1) return null
  return n
}

export function trimOrNull(value: string): string | null {
  const t = value.trim()
  return t.length === 0 ? null : t
}

/** Validates material source fields against DB CHECKs (non-empty + type-aligned). */
export function validateMaterialSources(input: {
  materialType: DbMaterialType
  fileUrl: string | null
  externalUrl: string | null
  content: string | null
}): string | null {
  const normalized = normalizeMaterialSources(input)
  const { materialType } = input
  const { fileUrl, externalUrl, content } = normalized
  const hasFile = Boolean(fileUrl)
  const hasExternal = Boolean(externalUrl)
  const hasContent = Boolean(content)

  if (materialType === "text" && !hasContent) {
    return "Reading / text content requires written content."
  }
  if (materialType === "external_link") {
    if (!hasExternal) {
      return "External link content requires a URL."
    }
    if (!parseSafeHttpUrl(externalUrl)) {
      return "Enter a valid http(s) URL for the external link."
    }
    return null
  }
  if (
    materialType === "pdf" ||
    materialType === "document" ||
    materialType === "file"
  ) {
    if (!hasFile) {
      return "Upload a file or paste a link to the file."
    }
    if (!parseMaterialStorageRef(fileUrl) && !parseSafeHttpUrl(fileUrl)) {
      return "Upload the file again, or enter a valid http(s) file link."
    }
    return null
  }
  if (materialType === "video") {
    if (!hasFile && !hasExternal) {
      return "Video content requires a YouTube/Vimeo URL or a direct video file URL."
    }
    if (hasExternal && !parseSafeHttpUrl(externalUrl)) {
      return "Enter a valid http(s) video URL."
    }
    if (hasFile && !parseSafeHttpUrl(fileUrl)) {
      return "Enter a valid http(s) video file URL."
    }
    return null
  }

  if (!hasFile && !hasExternal && !hasContent) {
    return "Provide the source required for this content type."
  }
  return null
}

/** Temporary sort_order used when swapping two rows under UNIQUE (parent, sort_order). */
export const SORT_ORDER_SWAP_TEMP = 1_000_000

export function summarizeLearningContent(modules: LearningModule[]): {
  moduleCount: number
  lessonCount: number
  publishedCount: number
  draftCount: number
  materialCount: number
} {
  let lessonCount = 0
  let publishedCount = 0
  let materialCount = 0
  for (const mod of modules) {
    for (const lesson of mod.lessons) {
      lessonCount += 1
      if (lesson.isPublished) publishedCount += 1
      materialCount += lesson.materials.length
    }
  }
  return {
    moduleCount: modules.length,
    lessonCount,
    publishedCount,
    draftCount: lessonCount - publishedCount,
    materialCount,
  }
}
