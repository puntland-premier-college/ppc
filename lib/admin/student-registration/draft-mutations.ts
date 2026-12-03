import type { SupabaseClient } from "@supabase/supabase-js"

import { authorizeAdminCaller } from "@/lib/provisioning/authorize"
import { canDeleteAdmissionDocument } from "@/lib/admin/student-registration/integrity"
import {
  formStateToDbPayload,
  isDocumentType,
  rowToFormState,
  validateStep,
} from "@/lib/admin/student-registration/validate"
import {
  loadRegistrationFormOptions,
} from "@/lib/admin/student-registration/options"
import { removeStorageAfterMetadataDelete } from "@/lib/admin/student-registration/orphan-storage"
import {
  removeAdmissionDocumentFile,
  uploadAdmissionDocumentFile,
} from "@/lib/admin/student-registration/storage"
import type {
  AdmissionDocumentMeta,
  AdmissionFormState,
  AdmissionStep,
} from "@/lib/admin/student-registration/types"
import { emptyAdmissionFormState } from "@/lib/admin/student-registration/types"
import { createClient } from "@/lib/supabase/server"

export type DraftMutationResult =
  | {
      ok: true
      admissionId: string
      form: AdmissionFormState
      documents: AdmissionDocumentMeta[]
      message: string
      /** Present when Storage delete failed after metadata removal — run orphan reconcile. */
      orphanStoragePath?: string
    }
  | { ok: false; code: string; message: string; field?: string }

async function requireAdminClient(): Promise<
  | { ok: true; supabase: SupabaseClient; adminUserId: string }
  | { ok: false; result: DraftMutationResult }
> {
  const authz = await authorizeAdminCaller(undefined, { section: "students", level: "manage" })
  if (!authz.ok) {
    return {
      ok: false,
      result: { ok: false, code: "forbidden", message: authz.message },
    }
  }
  const supabase = await createClient()
  return { ok: true, supabase, adminUserId: authz.actor.userId }
}

async function loadDocuments(
  supabase: SupabaseClient,
  admissionId: string,
): Promise<AdmissionDocumentMeta[]> {
  const { data } = await supabase
    .from("admission_documents")
    .select("id, document_type, file_name, storage_path, mime_type, byte_size")
    .eq("admission_id", admissionId)
    .order("created_at", { ascending: true })

  return (data ?? []).map((row) => ({
    id: String((row as { id?: string }).id ?? ""),
    documentType: String(
      (row as { document_type?: string }).document_type ?? "",
    ) as AdmissionDocumentMeta["documentType"],
    fileName: String((row as { file_name?: string }).file_name ?? ""),
    storagePath: String((row as { storage_path?: string }).storage_path ?? ""),
    mimeType: String((row as { mime_type?: string }).mime_type ?? ""),
    byteSize: Number((row as { byte_size?: number }).byte_size ?? 0),
  }))
}

function mapRowToForm(row: Record<string, unknown>): AdmissionFormState {
  return {
    ...emptyAdmissionFormState(),
    ...rowToFormState(row),
    temporaryPassword: "",
    accountStatus: "Active",
  }
}

export async function createAdmissionDraft(): Promise<DraftMutationResult> {
  const gate = await requireAdminClient()
  if (!gate.ok) return gate.result

  const { data, error } = await gate.supabase
    .from("admission_records")
    .insert({
      source: "admin",
      status: "draft",
      created_by: gate.adminUserId,
      first_name: "",
      last_name: "",
      email: "",
      country: "Somalia",
      nationality: "Somali",
      admission_type: "new",
      self_responsible: false,
      is_transfer: false,
    })
    .select("*")
    .maybeSingle()

  if (error || !data?.id) {
    return {
      ok: false,
      code: "db_error",
      message:
        "Could not create an admission draft. Ensure the admission registration migration is applied.",
    }
  }

  return {
    ok: true,
    admissionId: String(data.id),
    form: mapRowToForm(data as Record<string, unknown>),
    documents: [],
    message: "Draft created.",
  }
}

export async function loadAdmissionDraft(
  admissionId: string,
): Promise<DraftMutationResult> {
  const gate = await requireAdminClient()
  if (!gate.ok) return gate.result

  const { data, error } = await gate.supabase
    .from("admission_records")
    .select("*")
    .eq("id", admissionId)
    .maybeSingle()

  if (error || !data) {
    return { ok: false, code: "not_found", message: "Admission draft not found." }
  }

  if (String((data as { status?: string }).status) === "registered") {
    return {
      ok: false,
      code: "conflict",
      message: "This admission is already registered.",
    }
  }

  const documents = await loadDocuments(gate.supabase, admissionId)
  return {
    ok: true,
    admissionId,
    form: mapRowToForm(data as Record<string, unknown>),
    documents,
    message: "Draft loaded.",
  }
}

export async function saveAdmissionDraftStep(input: {
  admissionId: string
  step: AdmissionStep
  form: AdmissionFormState
}): Promise<DraftMutationResult> {
  const gate = await requireAdminClient()
  if (!gate.ok) return gate.result

  const optionsResult = await loadRegistrationFormOptions()
  if (!optionsResult.ok) {
    return { ok: false, code: "db_error", message: optionsResult.message }
  }

  const documents = await loadDocuments(gate.supabase, input.admissionId)
  const issues = validateStep(
    input.step,
    input.form,
    optionsResult.options,
    documents,
  )
  // Draft save allows incomplete later steps; only validate the current step
  // except temporary password on admission step may be stored client-side only.
  const filtered =
    input.step === "admission"
      ? issues.filter((i) => i.field !== "temporaryPassword")
      : issues

  if (filtered.length > 0) {
    return {
      ok: false,
      code: "validation",
      message: filtered[0].message,
      field: filtered[0].field,
    }
  }

  const payload = formStateToDbPayload(input.form)
  const { data, error } = await gate.supabase
    .from("admission_records")
    .update(payload)
    .eq("id", input.admissionId)
    .eq("status", "draft")
    .select("*")
    .maybeSingle()

  if (error || !data) {
    return {
      ok: false,
      code: "db_error",
      message: "Could not save the draft. It may already be registered.",
    }
  }

  return {
    ok: true,
    admissionId: input.admissionId,
    form: {
      ...mapRowToForm(data as Record<string, unknown>),
      temporaryPassword: input.form.temporaryPassword,
      accountStatus: input.form.accountStatus,
    },
    documents,
    message: "Draft saved.",
  }
}

export async function uploadAdmissionDocument(input: {
  admissionId: string
  documentType: string
  file: File
}): Promise<DraftMutationResult> {
  const gate = await requireAdminClient()
  if (!gate.ok) return gate.result

  if (!isDocumentType(input.documentType)) {
    return { ok: false, code: "validation", message: "Invalid document type." }
  }

  const { data: record, error: lookupError } = await gate.supabase
    .from("admission_records")
    .select("id, status")
    .eq("id", input.admissionId)
    .maybeSingle()

  if (lookupError || !record) {
    return { ok: false, code: "not_found", message: "Admission draft not found." }
  }
  const status = String((record as { status?: string }).status ?? "")
  if (status !== "draft") {
    return {
      ok: false,
      code: "conflict",
      message:
        "Documents can only be uploaded or replaced on draft admissions.",
    }
  }

  // Safe replace (draft only):
  // 1) upload new object  2) update/insert metadata  3) delete old object
  // Never delete the old object before metadata points at the new path.
  const existing = await loadDocuments(gate.supabase, input.admissionId)
  const prior = existing.find((d) => d.documentType === input.documentType)

  const uploaded = await uploadAdmissionDocumentFile(
    input.admissionId,
    input.documentType,
    input.file,
  )
  if (!uploaded.ok) {
    return {
      ok: false,
      code: uploaded.code,
      message: uploaded.message,
    }
  }

  if (prior) {
    const { error: updateError } = await gate.supabase
      .from("admission_documents")
      .update({
        file_name: uploaded.data.fileName,
        storage_path: uploaded.data.storagePath,
        mime_type: uploaded.data.mimeType,
        byte_size: uploaded.data.byteSize,
        uploaded_by: gate.adminUserId,
      })
      .eq("id", prior.id)

    if (updateError) {
      await removeAdmissionDocumentFile(uploaded.data.storagePath)
      return {
        ok: false,
        code: "db_error",
        message: "Document metadata could not be updated.",
      }
    }

    if (prior.storagePath !== uploaded.data.storagePath) {
      await removeAdmissionDocumentFile(prior.storagePath)
    }
  } else {
    const { error: insertError } = await gate.supabase
      .from("admission_documents")
      .insert({
        admission_id: input.admissionId,
        document_type: input.documentType,
        file_name: uploaded.data.fileName,
        storage_path: uploaded.data.storagePath,
        mime_type: uploaded.data.mimeType,
        byte_size: uploaded.data.byteSize,
        uploaded_by: gate.adminUserId,
      })

    if (insertError) {
      await removeAdmissionDocumentFile(uploaded.data.storagePath)
      return {
        ok: false,
        code: "db_error",
        message: "Document metadata could not be saved.",
      }
    }
  }

  const loaded = await loadAdmissionDraft(input.admissionId)
  if (!loaded.ok) return loaded
  return { ...loaded, message: prior ? "Document replaced." : "Document uploaded." }
}

export async function removeAdmissionDocument(input: {
  admissionId: string
  documentId: string
}): Promise<DraftMutationResult> {
  const gate = await requireAdminClient()
  if (!gate.ok) return gate.result

  const { data: record } = await gate.supabase
    .from("admission_records")
    .select("id, status, admission_type")
    .eq("id", input.admissionId)
    .maybeSingle()

  if (!record) {
    return { ok: false, code: "not_found", message: "Admission draft not found." }
  }

  const admissionStatus = String((record as { status?: string }).status ?? "")
  const admissionType =
    typeof (record as { admission_type?: string | null }).admission_type === "string"
      ? String((record as { admission_type?: string }).admission_type)
      : null

  if (admissionStatus === "registered") {
    return {
      ok: false,
      code: "conflict",
      message: "Documents cannot be removed from a registered admission.",
    }
  }

  const { data: doc, error } = await gate.supabase
    .from("admission_documents")
    .select("id, storage_path, admission_id, document_type")
    .eq("id", input.documentId)
    .eq("admission_id", input.admissionId)
    .maybeSingle()

  if (error || !doc) {
    return { ok: false, code: "not_found", message: "Document not found." }
  }

  const documentType = String(
    (doc as { document_type?: string }).document_type ?? "",
  )
  const guard = canDeleteAdmissionDocument({
    admissionStatus,
    documentType,
    admissionType,
  })
  if (!guard.ok) {
    return { ok: false, code: "conflict", message: guard.message }
  }

  // Delete metadata first (DB guard + RLS), then Storage.
  // If Storage delete fails, metadata is already gone → orphan object; report path
  // for reconcileAdmissionOrphanStorage (never auto-delete registered orphans).
  const { error: deleteError } = await gate.supabase
    .from("admission_documents")
    .delete()
    .eq("id", input.documentId)
  if (deleteError) {
    return {
      ok: false,
      code: "db_error",
      message: "Document metadata could not be removed.",
    }
  }

  const path = String((doc as { storage_path?: string }).storage_path ?? "")
  const storageResult = await removeStorageAfterMetadataDelete(path)
  const loaded = await loadAdmissionDraft(input.admissionId)
  if (!loaded.ok) return loaded

  if (!storageResult.removed) {
    return {
      ...loaded,
      message:
        "Document metadata removed, but the Storage object could not be deleted. Run orphan reconciliation for this admission.",
      orphanStoragePath: storageResult.orphanPath,
    }
  }

  return { ...loaded, message: "Document removed." }
}
