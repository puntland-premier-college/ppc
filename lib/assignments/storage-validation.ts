/**
 * Assignment V1 upload validation (extension + declared MIME + magic bytes).
 * Browser MIME is never trusted alone.
 */

import {
  ALLOWED_ASSIGNMENT_EXTENSIONS,
  ALLOWED_MIME_BY_EXTENSION,
  MAX_ASSIGNMENT_FILE_BYTES,
  type AllowedAssignmentExtension,
} from "@/lib/assignments/storage-config"

export type FileValidationOk = {
  ok: true
  extension: AllowedAssignmentExtension
  normalizedMime: string
  size: number
  safeOriginalName: string
}

export type FileValidationErr = {
  ok: false
  message: string
}

export type FileValidationResult = FileValidationOk | FileValidationErr

function extensionOf(filename: string): string {
  const base = filename.split(/[/\\]/).pop() ?? ""
  const idx = base.lastIndexOf(".")
  if (idx <= 0 || idx === base.length - 1) return ""
  return base.slice(idx + 1).toLowerCase()
}

function isAllowedExtension(ext: string): ext is AllowedAssignmentExtension {
  return (ALLOWED_ASSIGNMENT_EXTENSIONS as readonly string[]).includes(ext)
}

function sniffKind(
  bytes: Uint8Array,
): "pdf" | "png" | "jpeg" | "gif" | "webp" | "zip_family" | "ole" | "text" | "unknown" {
  if (bytes.length >= 5 && bytes[0] === 0x25 && bytes[1] === 0x50 && bytes[2] === 0x44 && bytes[3] === 0x46) {
    return "pdf" // %PDF
  }
  if (bytes.length >= 8 && bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e && bytes[3] === 0x47) {
    return "png"
  }
  if (bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) {
    return "jpeg"
  }
  if (
    bytes.length >= 6 &&
    bytes[0] === 0x47 &&
    bytes[1] === 0x49 &&
    bytes[2] === 0x46 &&
    bytes[3] === 0x38 &&
    (bytes[4] === 0x37 || bytes[4] === 0x39)
  ) {
    return "gif"
  }
  if (
    bytes.length >= 12 &&
    bytes[0] === 0x52 &&
    bytes[1] === 0x49 &&
    bytes[2] === 0x46 &&
    bytes[3] === 0x46 &&
    bytes[8] === 0x57 &&
    bytes[9] === 0x45 &&
    bytes[10] === 0x42 &&
    bytes[11] === 0x50
  ) {
    return "webp"
  }
  if (bytes.length >= 4 && bytes[0] === 0x50 && bytes[1] === 0x4b && (bytes[2] === 0x03 || bytes[2] === 0x05 || bytes[2] === 0x07)) {
    return "zip_family" // zip / docx
  }
  if (
    bytes.length >= 8 &&
    bytes[0] === 0xd0 &&
    bytes[1] === 0xcf &&
    bytes[2] === 0x11 &&
    bytes[3] === 0xe0
  ) {
    return "ole" // legacy .doc
  }
  // Allow UTF-8 / ASCII text without NULs in the sniff window
  const sample = bytes.subarray(0, Math.min(bytes.length, 512))
  if (sample.every((b) => b === 0x09 || b === 0x0a || b === 0x0d || (b >= 0x20 && b !== 0x7f) || b >= 0x80)) {
    return "text"
  }
  return "unknown"
}

function magicMatchesExtension(
  ext: AllowedAssignmentExtension,
  kind: ReturnType<typeof sniffKind>,
): boolean {
  switch (ext) {
    case "pdf":
      return kind === "pdf"
    case "png":
      return kind === "png"
    case "jpg":
    case "jpeg":
      return kind === "jpeg"
    case "gif":
      return kind === "gif"
    case "webp":
      return kind === "webp"
    case "txt":
      return kind === "text"
    case "doc":
      return kind === "ole"
    case "docx":
    case "pptx":
    case "xlsx":
    case "zip":
      return kind === "zip_family"
    default:
      return false
  }
}

function normalizeMime(mime: string, ext: AllowedAssignmentExtension): string {
  const trimmed = mime.trim().toLowerCase()
  const allowed = ALLOWED_MIME_BY_EXTENSION[ext]
  if (allowed.some((m) => trimmed === m || trimmed.startsWith(`${m};`))) {
    return allowed[0]
  }
  // Empty / octet-stream: rely on magic + extension
  if (!trimmed || trimmed === "application/octet-stream") {
    return allowed[0]
  }
  return ""
}

export async function validateAssignmentUploadFile(input: {
  filename: string
  mimeType: string
  size: number
  bytes: ArrayBuffer | Uint8Array
}): Promise<FileValidationResult> {
  if (!Number.isFinite(input.size) || input.size <= 0) {
    return { ok: false, message: "File is empty or invalid." }
  }
  if (input.size > MAX_ASSIGNMENT_FILE_BYTES) {
    return {
      ok: false,
      message: `File exceeds the maximum size of ${Math.floor(MAX_ASSIGNMENT_FILE_BYTES / (1024 * 1024))} MB.`,
    }
  }

  const ext = extensionOf(input.filename)
  if (!isAllowedExtension(ext)) {
    return {
      ok: false,
      message: `File type .${ext || "unknown"} is not allowed.`,
    }
  }

  const normalizedMime = normalizeMime(input.mimeType, ext)
  if (!normalizedMime) {
    return { ok: false, message: "File MIME type is not allowed for this extension." }
  }

  const view =
    input.bytes instanceof Uint8Array
      ? input.bytes
      : new Uint8Array(input.bytes)
  if (view.byteLength !== input.size && view.byteLength > 0) {
    // Prefer actual buffer length when provided
  }
  const kind = sniffKind(view)
  if (!magicMatchesExtension(ext, kind)) {
    return {
      ok: false,
      message: "File contents do not match the declared file type.",
    }
  }

  const safeOriginalName = input.filename.split(/[/\\]/).pop()?.trim() || `file.${ext}`

  return {
    ok: true,
    extension: ext,
    normalizedMime,
    size: input.size,
    safeOriginalName,
  }
}
