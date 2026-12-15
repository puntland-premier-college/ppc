/**
 * Server-only: a student's own documents (student portal).
 *
 * Shows documents from the student's registration (admission_documents, read-only here) and
 * documents the student uploads from the portal (student_documents). Uploads go straight from the
 * browser to private storage through a one-time signed upload URL, then are recorded.
 * Session client + RLS only (students see and change only their own).
 */

import { getPortalSession } from "@/lib/auth/access"
import { ADMISSION_DOCUMENTS_BUCKET } from "@/lib/admin/student-registration/storage-paths"
import { createClient } from "@/lib/supabase/server"
import {
  safeDocumentFileName,
  STUDENT_DOCUMENT_LABELS,
  STUDENT_DOCUMENT_TYPES,
  validateStudentDocument,
  type StudentDocumentType,
} from "@/lib/student/documents-shared"

export { STUDENT_DOCUMENT_LABELS, STUDENT_DOCUMENT_TYPES, type StudentDocumentType }

const SIGNED_URL_SECONDS = 10 * 60

export type MyDocument = {
  id: string
  type: StudentDocumentType
  fileName: string
  mimeType: string
  byteSize: number
  uploadedAt: string
  url: string | null
  /** "registration": from the admission (read-only); "portal": uploaded by the student. */
  source: "registration" | "portal"
}

export type MyDocumentsResult = { ok: true; documents: MyDocument[] } | { ok: false; message: string }

type Row = Record<string, unknown>

function isType(value: unknown): value is StudentDocumentType {
  return (STUDENT_DOCUMENT_TYPES as readonly string[]).includes(String(value))
}

async function studentSession() {
  const session = await getPortalSession()
  return session && session.roles.includes("student") ? session : null
}

export async function listMyDocuments(): Promise<MyDocumentsResult> {
  const session = await studentSession()
  if (!session) return { ok: false, message: "Sign in as a student to see your documents." }
  try {
    const sb = await createClient()
    const [own, admissions] = await Promise.all([
      sb
        .from("student_documents")
        .select("id, document_type, file_name, storage_path, mime_type, byte_size, created_at")
        .eq("student_id", session.userId)
        .order("created_at", { ascending: false }),
      sb
        .from("admission_records")
        .select("id, admission_documents ( id, document_type, file_name, storage_path, mime_type, byte_size, created_at )")
        .eq("student_user_id", session.userId)
        .eq("status", "registered"),
    ])
    if (own.error) return { ok: false, message: "Your documents could not be loaded." }

    const rows: Array<{ row: Row; source: MyDocument["source"] }> = [
      ...((own.data ?? []) as Row[]).map((row) => ({ row, source: "portal" as const })),
      ...((admissions.data ?? []) as Row[]).flatMap((a) =>
        ((Array.isArray(a.admission_documents) ? a.admission_documents : []) as Row[]).map((row) => ({
          row,
          source: "registration" as const,
        })),
      ),
    ].filter(({ row }) => isType(row.document_type))

    const paths = rows.map(({ row }) => String(row.storage_path))
    const urlByPath = new Map<string, string>()
    if (paths.length) {
      const { data } = await sb.storage.from(ADMISSION_DOCUMENTS_BUCKET).createSignedUrls(paths, SIGNED_URL_SECONDS)
      for (const item of data ?? []) if (item.path && item.signedUrl) urlByPath.set(item.path, item.signedUrl)
    }

    return {
      ok: true,
      documents: rows.map(({ row, source }) => ({
        id: String(row.id),
        type: row.document_type as StudentDocumentType,
        fileName: String(row.file_name ?? ""),
        mimeType: String(row.mime_type ?? ""),
        byteSize: Number(row.byte_size ?? 0),
        uploadedAt: String(row.created_at ?? ""),
        url: urlByPath.get(String(row.storage_path)) ?? null,
        source,
      })),
    }
  } catch {
    return { ok: false, message: "Your documents could not be loaded." }
  }
}

export type UploadTicket =
  | { ok: true; signedUrl: string; path: string }
  | { ok: false; message: string }

/** Step 1: a one-time signed URL for the browser to upload to (storage RLS: own folder only). */
export async function prepareMyDocumentUpload(input: {
  type: string
  fileName: string
  size: number
  mime: string
}): Promise<UploadTicket> {
  const session = await studentSession()
  if (!session) return { ok: false, message: "Sign in as a student to upload documents." }
  const problem = validateStudentDocument(input)
  if (problem) return { ok: false, message: problem }

  const path = `students/${session.userId}/${input.type}/${crypto.randomUUID()}-${safeDocumentFileName(input.fileName)}`
  const sb = await createClient()
  const { data, error } = await sb.storage.from(ADMISSION_DOCUMENTS_BUCKET).createSignedUploadUrl(path)
  if (error || !data?.signedUrl) return { ok: false, message: "The upload could not be started. Please try again." }
  return { ok: true, signedUrl: data.signedUrl, path }
}

/** Step 2: record the uploaded file. */
export async function confirmMyDocument(input: {
  type: string
  path: string
  fileName: string
  size: number
  mime: string
}): Promise<{ ok: true; message: string } | { ok: false; message: string }> {
  const session = await studentSession()
  if (!session) return { ok: false, message: "Sign in as a student to upload documents." }
  const problem = validateStudentDocument(input)
  if (problem) return { ok: false, message: problem }
  if (!input.path.startsWith(`students/${session.userId}/${input.type}/`)) {
    return { ok: false, message: "The uploaded file could not be matched to your account." }
  }

  const sb = await createClient()
  const { error } = await sb.from("student_documents").insert({
    student_id: session.userId,
    document_type: input.type,
    file_name: input.fileName.trim().slice(0, 160),
    storage_path: input.path,
    mime_type: input.mime,
    byte_size: input.size,
  })
  if (error) {
    await sb.storage.from(ADMISSION_DOCUMENTS_BUCKET).remove([input.path])
    return { ok: false, message: "The document could not be saved. Please try again." }
  }
  return { ok: true, message: `${STUDENT_DOCUMENT_LABELS[input.type as StudentDocumentType]} uploaded.` }
}

/** Removes a document the student uploaded from the portal (registration documents are kept). */
export async function deleteMyDocument(
  id: string,
): Promise<{ ok: true; message: string } | { ok: false; message: string }> {
  const session = await studentSession()
  if (!session) return { ok: false, message: "Sign in as a student to manage documents." }
  const sb = await createClient()
  const { data: row } = await sb
    .from("student_documents")
    .select("id, storage_path")
    .eq("id", id)
    .eq("student_id", session.userId)
    .maybeSingle()
  if (!row) return { ok: false, message: "Document not found." }
  const { error } = await sb.from("student_documents").delete().eq("id", id)
  if (error) return { ok: false, message: "The document could not be removed." }
  await sb.storage.from(ADMISSION_DOCUMENTS_BUCKET).remove([String(row.storage_path)])
  return { ok: true, message: "Document removed." }
}
