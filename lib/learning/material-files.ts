/**
 * Lesson material file uploads (pure helpers; safe for client and server).
 *
 * Uploaded files live in private bucket ppc-storage under
 *   learning/{course_id}/{lesson_id}/{timestamp}-{file name}
 * and lesson_materials.file_url stores "storage:" + that path. Readers get a
 * short-lived signed URL; the bucket is never public.
 */

export const MATERIAL_FILE_PREFIX = "learning" as const
export const MATERIAL_STORAGE_REF = "storage:" as const

/** Matches the project's 50 MiB storage limit. */
export const MAX_MATERIAL_FILE_BYTES = 50 * 1024 * 1024

export const MATERIAL_FILE_TYPES: Record<string, string[]> = {
  pdf: ["application/pdf"],
  doc: ["application/msword"],
  docx: ["application/vnd.openxmlformats-officedocument.wordprocessingml.document"],
  ppt: ["application/vnd.ms-powerpoint"],
  pptx: ["application/vnd.openxmlformats-officedocument.presentationml.presentation"],
  xls: ["application/vnd.ms-excel"],
  xlsx: ["application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"],
  odt: ["application/vnd.oasis.opendocument.text"],
  odp: ["application/vnd.oasis.opendocument.presentation"],
  txt: ["text/plain"],
}

/** Value for <input accept>. */
export const MATERIAL_FILE_ACCEPT = Object.keys(MATERIAL_FILE_TYPES)
  .map((ext) => `.${ext}`)
  .join(",")

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i

function extensionOf(name: string): string {
  const dot = name.lastIndexOf(".")
  return dot < 0 ? "" : name.slice(dot + 1).toLowerCase()
}

export function sanitizeMaterialFileName(name: string): string {
  const base = name.trim().replace(/\\/g, "/").split("/").pop() ?? "file"
  const ext = extensionOf(base)
  const stem = (ext ? base.slice(0, -(ext.length + 1)) : base)
    .replace(/[^a-zA-Z0-9._-]+/g, "-")
    .replace(/^[-.]+|[-.]+$/g, "")
    .slice(0, 80)
  return `${stem || "file"}${ext ? `.${ext}` : ""}`
}

/** Returns an error message, or null when the file may be uploaded. */
export function validateMaterialFile(file: { name: string; size: number; type: string }): string | null {
  if (!file.name || file.size <= 0) return "Choose a file to upload."
  if (file.size > MAX_MATERIAL_FILE_BYTES) return "The file is larger than 50 MB. Choose a smaller file."
  const ext = extensionOf(file.name)
  const types = MATERIAL_FILE_TYPES[ext]
  if (!types) return "Only PDF, Word, PowerPoint, Excel, OpenDocument or text files can be uploaded."
  // Some browsers send no type (or a generic one) for Office files; the extension decides then.
  if (file.type && file.type !== "application/octet-stream" && !types.includes(file.type)) {
    return "The file type does not match its extension. Save it again as a normal document and retry."
  }
  return null
}

export function contentTypeForMaterialFile(name: string): string {
  return MATERIAL_FILE_TYPES[extensionOf(name)]?.[0] ?? "application/octet-stream"
}

export function buildMaterialFilePath(courseId: string, lessonId: string, fileName: string, now = Date.now()): string {
  if (!UUID_RE.test(courseId) || !UUID_RE.test(lessonId)) {
    throw new Error("Course and lesson ids must be uuids for material file paths.")
  }
  return `${MATERIAL_FILE_PREFIX}/${courseId.toLowerCase()}/${lessonId.toLowerCase()}/${now}-${sanitizeMaterialFileName(fileName)}`
}

/** Storage path inside the bucket when value is a valid "storage:learning/..." ref; otherwise null. */
export function parseMaterialStorageRef(value: string | null | undefined): string | null {
  const v = value?.trim()
  if (!v || !v.startsWith(MATERIAL_STORAGE_REF)) return null
  const path = v.slice(MATERIAL_STORAGE_REF.length)
  const parts = path.split("/")
  if (
    parts.length !== 4 ||
    parts[0] !== MATERIAL_FILE_PREFIX ||
    !UUID_RE.test(parts[1] ?? "") ||
    !UUID_RE.test(parts[2] ?? "") ||
    !/^\d+-[a-zA-Z0-9._-]+$/.test(parts[3] ?? "") ||
    parts[3]!.includes("..")
  ) {
    return null
  }
  return path
}

export function toMaterialStorageRef(path: string): string {
  return `${MATERIAL_STORAGE_REF}${path}`
}

/** Readable file name for an uploaded file ref (timestamp removed). */
export function materialFileDisplayName(value: string | null | undefined): string | null {
  const path = parseMaterialStorageRef(value)
  if (!path) return null
  const last = path.split("/").pop() ?? ""
  return last.replace(/^\d+-/, "")
}

export function formatFileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`
}
