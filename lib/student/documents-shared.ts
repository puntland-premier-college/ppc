/** Student portal documents: shared constants and checks (safe for client and server). */

export const STUDENT_DOCUMENT_TYPES = [
  "photo",
  "national_id",
  "certificate",
  "transcript",
  "transfer_documents",
  "other",
] as const
export type StudentDocumentType = (typeof STUDENT_DOCUMENT_TYPES)[number]

export const STUDENT_DOCUMENT_LABELS: Record<StudentDocumentType, string> = {
  photo: "Passport-size Photograph",
  national_id: "National ID / Passport",
  certificate: "Secondary School Certificate",
  transcript: "Academic Transcript",
  transfer_documents: "Transfer Supporting Documents",
  other: "Other Supporting Documents",
}

export const STUDENT_DOCUMENT_MIME = ["application/pdf", "image/jpeg", "image/png", "image/webp"] as const
export const STUDENT_DOCUMENT_MAX_BYTES = 10 * 1024 * 1024
export function validateStudentDocument(input: {
  type: string
  fileName: string
  size: number
  mime: string
}): string | null {
  if (!isStudentDocumentType(input.type)) return "Choose a document type."
  if (!input.fileName.trim()) return "Choose a file to upload."
  if (!(STUDENT_DOCUMENT_MIME as readonly string[]).includes(input.mime)) {
    return "Use a PDF, JPG, PNG or WEBP file."
  }
  if (!Number.isFinite(input.size) || input.size <= 0) return "Choose a file to upload."
  if (input.size > STUDENT_DOCUMENT_MAX_BYTES) return "The file is larger than 10 MB."
  return null
}

export function safeDocumentFileName(name: string): string {
  const base = name.trim().replace(/\\/g, "/").split("/").pop() ?? "document"
  const dot = base.lastIndexOf(".")
  const ext = dot > 0 ? base.slice(dot + 1).toLowerCase().replace(/[^a-z0-9]/g, "") : ""
  const stem = (dot > 0 ? base.slice(0, dot) : base).replace(/[^a-zA-Z0-9._-]+/g, "-").replace(/^[-.]+|[-.]+$/g, "")
  return `${stem.slice(0, 80) || "document"}${ext ? `.${ext}` : ""}`
}

export function isStudentDocumentType(value: unknown): value is StudentDocumentType {
  return (STUDENT_DOCUMENT_TYPES as readonly string[]).includes(String(value))
}
