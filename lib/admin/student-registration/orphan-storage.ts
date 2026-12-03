/**
 * Admin-only orphan Storage reconciliation for admission-documents.
 *
 * Recovery procedure:
 * 1. List objects under admin/{admissionId}/ in private bucket admission-documents.
 * 2. Load admission_documents.storage_path rows for that admission.
 * 3. Paths in Storage but not in metadata are orphans.
 * 4. If admission status is draft|submitted|under_review → admin may delete orphan.
 * 5. If admission is registered (or unknown) → report only; never auto-delete.
 *
 * Never import from Client Components.
 */

import type { SupabaseClient } from "@supabase/supabase-js"

import { authorizeAdminCaller } from "@/lib/provisioning/authorize"
import {
  canReconcileOrphanStorageObject,
  type OrphanStorageCandidate,
} from "@/lib/admin/student-registration/integrity"
import {
  ADMISSION_DOCUMENTS_BUCKET,
  assertAdmissionDocumentPath,
} from "@/lib/admin/student-registration/storage-paths"
import { createClient } from "@/lib/supabase/server"

export type OrphanReportItem = OrphanStorageCandidate & {
  action: "delete" | "report_only"
}

export type OrphanReconcileResult =
  | {
      ok: true
      orphans: OrphanReportItem[]
      deleted: string[]
      reported: string[]
      message: string
    }
  | { ok: false; code: string; message: string }

function parseAdmissionIdFromPath(path: string): string | null {
  const parts = path.split("/")
  if (parts.length < 3 || parts[0] !== "admin") return null
  return parts[1] || null
}

export async function reconcileAdmissionOrphanStorage(input: {
  admissionId: string
  /** When true, delete orphans that the policy allows (never registered). */
  deleteAllowed?: boolean
}): Promise<OrphanReconcileResult> {
  const authz = await authorizeAdminCaller(undefined, { section: "students", level: "manage" })
  if (!authz.ok) {
    return { ok: false, code: "forbidden", message: authz.message }
  }

  const admissionId = input.admissionId.trim()
  if (!admissionId) {
    return { ok: false, code: "validation", message: "Admission id is required." }
  }

  const supabase = await createClient()
  const { data: record, error: recordError } = await supabase
    .from("admission_records")
    .select("id, status")
    .eq("id", admissionId)
    .maybeSingle()

  if (recordError || !record) {
    return { ok: false, code: "not_found", message: "Admission record not found." }
  }

  const admissionStatus = String((record as { status?: string }).status ?? "")

  const { data: docs } = await supabase
    .from("admission_documents")
    .select("storage_path")
    .eq("admission_id", admissionId)

  const known = new Set(
    (docs ?? []).map((row) =>
      String((row as { storage_path?: string }).storage_path ?? ""),
    ),
  )

  const prefix = `admin/${admissionId}`
  const { data: listed, error: listError } = await supabase.storage
    .from(ADMISSION_DOCUMENTS_BUCKET)
    .list(prefix, { limit: 1000 })

  // list() returns entries in the folder; recurse one level for document_type folders.
  if (listError) {
    return {
      ok: false,
      code: "storage_error",
      message: "Could not list admission storage objects.",
    }
  }

  const orphanPaths: string[] = []
  for (const entry of listed ?? []) {
    const name = String((entry as { name?: string }).name ?? "")
    if (!name) continue
    // Document-type folders
    const { data: files } = await supabase.storage
      .from(ADMISSION_DOCUMENTS_BUCKET)
      .list(`${prefix}/${name}`, { limit: 1000 })
    for (const file of files ?? []) {
      const fileName = String((file as { name?: string }).name ?? "")
      if (!fileName) continue
      const fullPath = `${prefix}/${name}/${fileName}`
      try {
        assertAdmissionDocumentPath(fullPath)
      } catch {
        continue
      }
      if (!known.has(fullPath)) orphanPaths.push(fullPath)
    }
  }

  const orphans: OrphanReportItem[] = []
  const deleted: string[] = []
  const reported: string[] = []

  for (const storagePath of orphanPaths) {
    const candidate: OrphanStorageCandidate = {
      storagePath,
      admissionId,
      admissionStatus,
    }
    const decision = canReconcileOrphanStorageObject(candidate)
    if (!decision.ok) continue
    orphans.push({ ...candidate, action: decision.action })

    if (input.deleteAllowed && decision.action === "delete") {
      const { error } = await supabase.storage
        .from(ADMISSION_DOCUMENTS_BUCKET)
        .remove([storagePath])
      if (!error) deleted.push(storagePath)
      else reported.push(storagePath)
    } else {
      reported.push(storagePath)
    }
  }

  return {
    ok: true,
    orphans,
    deleted,
    reported,
    message: input.deleteAllowed
      ? `Reconciliation complete. Deleted ${deleted.length}; reported ${reported.length}.`
      : `Found ${orphans.length} orphan object(s). Registered admissions are report-only.`,
  }
}

export type SessionClientFactory = () => Promise<SupabaseClient>

/**
 * After metadata delete succeeds, attempt Storage delete.
 * On failure, return the path for admin orphan reconciliation.
 */
export async function removeStorageAfterMetadataDelete(
  storagePath: string,
  createSessionClient: SessionClientFactory = createClient,
): Promise<{ removed: true } | { removed: false; orphanPath: string }> {
  try {
    assertAdmissionDocumentPath(storagePath)
  } catch {
    return { removed: false, orphanPath: storagePath }
  }
  const supabase = await createSessionClient()
  const { error } = await supabase.storage
    .from(ADMISSION_DOCUMENTS_BUCKET)
    .remove([storagePath])
  if (error) {
    return { removed: false, orphanPath: storagePath }
  }
  return { removed: true }
}
