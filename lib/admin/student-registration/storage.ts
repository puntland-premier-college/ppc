/**
 * Session-client uploads for private admission-documents bucket.
 * Admin RLS only. Never uses service_role for storage.
 */

import type { SupabaseClient } from "@supabase/supabase-js"

import {
  ADMISSION_DOCUMENTS_BUCKET,
  assertAdmissionDocumentPath,
  buildAdmissionDocumentPath,
} from "@/lib/admin/student-registration/storage-paths"
import type { AdmissionDocumentType } from "@/lib/admin/student-registration/types"
import { createClient } from "@/lib/supabase/server"

/**
 * Uploads go through a Server Action, so they must fit both the Server Action
 * bodySizeLimit (next.config.mjs, 5mb) and Vercel's ~4.5 MB function request cap.
 * Keep in sync with MAX_UPLOAD_BYTES in the registration wizard.
 */
const MAX_BYTES = 4 * 1024 * 1024
const ALLOWED_TYPES = new Set([
  "application/pdf",
  "image/jpeg",
  "image/png",
  "image/webp",
])

export type AdmissionStorageResult<T> =
  | { ok: true; data: T }
  | { ok: false; code: "validation" | "storage_error"; message: string }

function validateFile(file: File): AdmissionStorageResult<File> {
  if (!(file instanceof File) || file.size <= 0) {
    return { ok: false, code: "validation", message: "Choose a file to upload." }
  }
  if (file.size > MAX_BYTES) {
    return {
      ok: false,
      code: "validation",
      message: "File must be 4 MB or smaller.",
    }
  }
  if (!ALLOWED_TYPES.has(file.type)) {
    return {
      ok: false,
      code: "validation",
      message: "File must be PDF, JPEG, PNG, or WebP.",
    }
  }
  return { ok: true, data: file }
}

export async function uploadAdmissionDocumentFile(
  admissionId: string,
  documentType: AdmissionDocumentType,
  file: File,
  createSessionClient: () => Promise<SupabaseClient> = createClient,
): Promise<
  AdmissionStorageResult<{
    storagePath: string
    fileName: string
    mimeType: string
    byteSize: number
  }>
> {
  const validated = validateFile(file)
  if (!validated.ok) return validated

  let storagePath: string
  try {
    storagePath = buildAdmissionDocumentPath(
      admissionId,
      documentType,
      validated.data.name,
    )
    assertAdmissionDocumentPath(storagePath)
  } catch {
    return {
      ok: false,
      code: "validation",
      message: "Could not build a valid document path.",
    }
  }

  const supabase = await createSessionClient()
  const { error } = await supabase.storage
    .from(ADMISSION_DOCUMENTS_BUCKET)
    .upload(storagePath, validated.data, {
      contentType: validated.data.type,
      upsert: false,
    })

  if (error) {
    return {
      ok: false,
      code: "storage_error",
      message: "Document upload failed. Try again.",
    }
  }

  return {
    ok: true,
    data: {
      storagePath,
      fileName: validated.data.name,
      mimeType: validated.data.type,
      byteSize: validated.data.size,
    },
  }
}

export async function removeAdmissionDocumentFile(
  storagePath: string,
  createSessionClient: () => Promise<SupabaseClient> = createClient,
): Promise<AdmissionStorageResult<{ removed: true }>> {
  try {
    assertAdmissionDocumentPath(storagePath)
  } catch {
    return { ok: false, code: "validation", message: "Invalid document path." }
  }

  const supabase = await createSessionClient()
  const { error } = await supabase.storage
    .from(ADMISSION_DOCUMENTS_BUCKET)
    .remove([storagePath])

  if (error) {
    return {
      ok: false,
      code: "storage_error",
      message: "Could not remove the document.",
    }
  }
  return { ok: true, data: { removed: true } }
}
