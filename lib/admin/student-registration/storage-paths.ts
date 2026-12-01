import type { AdmissionDocumentType } from "@/lib/admin/student-registration/types"

export const ADMISSION_DOCUMENTS_BUCKET = "admission-documents"

const UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i

function sanitizeFileName(name: string): string {
  const base = name.trim().replace(/[^a-zA-Z0-9._-]+/g, "_").slice(0, 120)
  return base.length > 0 ? base : "document"
}

export function buildAdmissionDocumentPath(
  admissionId: string,
  documentType: AdmissionDocumentType,
  originalName: string,
): string {
  if (!UUID_RE.test(admissionId)) {
    throw new Error("Invalid admission id.")
  }
  const safeName = sanitizeFileName(originalName)
  const unique = crypto.randomUUID()
  return `admin/${admissionId}/${documentType}/${unique}-${safeName}`
}

export function assertAdmissionDocumentPath(path: string): void {
  const ok =
    /^admin\/[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}\/[a-z_]+\/.+/i.test(
      path,
    )
  if (!ok) throw new Error("Invalid admission document path.")
}
