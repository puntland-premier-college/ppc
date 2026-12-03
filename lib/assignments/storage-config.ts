/**
 * Assignment V1 Storage configuration (pure constants).
 * Bucket must remain private; paths live under assignments/ inside ppc-storage.
 */

export const PPC_STORAGE_BUCKET = "ppc-storage" as const

export const ASSIGNMENTS_ROOT = "assignments" as const
export const ATTACHMENTS_SEGMENT = "attachments" as const
export const SUBMISSIONS_SEGMENT = "submissions" as const
export const FEEDBACK_SEGMENT = "feedback" as const

/** Short-lived signed download URL lifetime (seconds). */
export const SIGNED_URL_EXPIRES_SECONDS = 60

/** Max upload size (bytes). 20 MiB. */
export const MAX_ASSIGNMENT_FILE_BYTES = 20 * 1024 * 1024

/**
 * Allowed extensions (lowercase, no dot).
 * Validated together with MIME + magic-byte checks.
 */
export const ALLOWED_ASSIGNMENT_EXTENSIONS = [
  "pdf",
  "png",
  "jpg",
  "jpeg",
  "gif",
  "webp",
  "txt",
  "doc",
  "docx",
  "zip",
  "pptx",
  "xlsx",
] as const

export type AllowedAssignmentExtension =
  (typeof ALLOWED_ASSIGNMENT_EXTENSIONS)[number]

/** Declared MIME types accepted for each extension (browser MIME is not trusted alone). */
export const ALLOWED_MIME_BY_EXTENSION: Record<
  AllowedAssignmentExtension,
  readonly string[]
> = {
  pdf: ["application/pdf"],
  png: ["image/png"],
  jpg: ["image/jpeg"],
  jpeg: ["image/jpeg"],
  gif: ["image/gif"],
  webp: ["image/webp"],
  txt: ["text/plain", "text/plain; charset=utf-8"],
  doc: ["application/msword"],
  docx: [
    "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
    "application/zip",
  ],
  zip: ["application/zip", "application/x-zip-compressed"],
  pptx: [
    "application/vnd.openxmlformats-officedocument.presentationml.presentation",
    "application/zip",
  ],
  xlsx: [
    "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    "application/zip",
  ],
}

export const EDITABLE_SUBMISSION_STATUSES = [
  "draft",
  "submitted",
  "late",
  "missing",
] as const
