/**
 * Instructor registration drafts: create, load, save, documents, list, delete.
 * Session client only (admin RLS); never service_role.
 */

import type { SupabaseClient } from "@supabase/supabase-js"

import {
  INSTRUCTOR_STEPS,
  INSTRUCTOR_STEP_LABELS,
  emptyInstructorForm,
  type InstructorDocumentMeta,
  type InstructorDocumentType,
  type InstructorFormOptions,
  type InstructorFormState,
  type InstructorStep,
} from "@/lib/admin/instructor-registration/types"
import {
  dbToInstructorForm,
  instructorFormToDb,
  isInstructorDocumentType,
  validateInstructorStep,
} from "@/lib/admin/instructor-registration/validate"
import { loadRegistrationFormOptions } from "@/lib/admin/student-registration/options"
import {
  defaultDraftQuery,
  isStaleDraft,
  pageDrafts,
  type DraftListQuery,
  type DraftPage,
} from "@/lib/admin/student-registration/drafts"
import { STALE_DRAFT_DAYS } from "@/lib/admin/student-registration/draft-types"
import { authorizeAdminCaller, type SessionLoader } from "@/lib/provisioning/authorize"
import { createClient } from "@/lib/supabase/server"

export const INSTRUCTOR_DOCUMENTS_BUCKET = "instructor-documents"
/** Must match the student limit: uploads go through a Server Action (5mb body limit, Vercel ~4.5 MB). */
const MAX_UPLOAD_BYTES = 4 * 1024 * 1024
const ALLOWED_MIME = new Set(["application/pdf", "image/jpeg", "image/png", "image/webp"])
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i
const PATH_RE = /^instructor\/[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}\/[a-z_]+\/.+/i
const MAX_DRAFTS_READ = 2000
const DAY_MS = 24 * 60 * 60 * 1000

export type InstructorDraftResult =
  | {
      ok: true
      admissionId: string
      form: InstructorFormState
      documents: InstructorDocumentMeta[]
      message: string
    }
  | { ok: false; code: string; message: string; field?: string }

export type InstructorDraftSummary = {
  id: string
  name: string | null
  email: string | null
  resumeStep: InstructorStep
  completedSteps: number
  documentCount: number
  createdAt: string
  updatedAt: string
  isStale: boolean
}

export type InstructorDraftsDeps = {
  loadSession?: SessionLoader
  createSessionClient?: () => Promise<SupabaseClient>
  now?: () => Date
}

type Row = Record<string, unknown>

function s(row: Row | null | undefined, key: string): string {
  const value = row?.[key]
  return typeof value === "string" ? value : ""
}

async function gate(
  deps: InstructorDraftsDeps = {},
): Promise<
  | { ok: true; supabase: SupabaseClient; adminUserId: string }
  | { ok: false; result: { ok: false; code: string; message: string } }
> {
  const authz = await authorizeAdminCaller(deps.loadSession, { section: "instructors", level: "manage" })
  if (!authz.ok) return { ok: false, result: { ok: false, code: "forbidden", message: authz.message } }
  const supabase = await (deps.createSessionClient ?? createClient)()
  return { ok: true, supabase, adminUserId: authz.actor.userId }
}

export async function loadInstructorFormOptions(): Promise<
  { ok: true; options: InstructorFormOptions } | { ok: false; message: string }
> {
  const result = await loadRegistrationFormOptions()
  if (!result.ok) return result
  return {
    ok: true,
    options: { faculties: result.options.faculties, departments: result.options.departments },
  }
}

function mapDocument(row: Row): InstructorDocumentMeta {
  return {
    id: s(row, "id"),
    documentType: s(row, "document_type") as InstructorDocumentType,
    fileName: s(row, "file_name"),
    storagePath: s(row, "storage_path"),
    mimeType: s(row, "mime_type"),
    byteSize: Number(row.byte_size ?? 0),
  }
}

async function loadDocuments(supabase: SupabaseClient, admissionId: string): Promise<InstructorDocumentMeta[]> {
  const { data } = await supabase
    .from("instructor_admission_documents")
    .select("id, document_type, file_name, storage_path, mime_type, byte_size")
    .eq("admission_id", admissionId)
    .order("created_at", { ascending: true })
  return ((data ?? []) as Row[]).map(mapDocument)
}

function rowToForm(row: Row): InstructorFormState {
  return { ...emptyInstructorForm(), ...dbToInstructorForm(row), temporaryPassword: "", accountStatus: "Active" }
}

export async function createInstructorDraft(deps: InstructorDraftsDeps = {}): Promise<InstructorDraftResult> {
  const g = await gate(deps)
  if (!g.ok) return g.result
  const { data, error } = await g.supabase
    .from("instructor_admission_records")
    .insert({ created_by: g.adminUserId, status: "draft" })
    .select("*")
    .maybeSingle()
  if (error || !data) {
    return {
      ok: false,
      code: "db_error",
      message: "Could not create an instructor draft. Ensure the instructor registration migration is applied.",
    }
  }
  return { ok: true, admissionId: s(data as Row, "id"), form: rowToForm(data as Row), documents: [], message: "Draft created." }
}

export async function loadInstructorDraft(
  admissionId: string,
  deps: InstructorDraftsDeps = {},
): Promise<InstructorDraftResult> {
  if (!UUID_RE.test(admissionId)) return { ok: false, code: "not_found", message: "Draft not found." }
  const g = await gate(deps)
  if (!g.ok) return g.result
  const { data } = await g.supabase
    .from("instructor_admission_records")
    .select("*")
    .eq("id", admissionId)
    .maybeSingle()
  if (!data) return { ok: false, code: "not_found", message: "Draft not found." }
  if (s(data as Row, "status") !== "draft") {
    return { ok: false, code: "conflict", message: "This instructor is already registered." }
  }
  return {
    ok: true,
    admissionId,
    form: rowToForm(data as Row),
    documents: await loadDocuments(g.supabase, admissionId),
    message: "Draft loaded.",
  }
}

export async function saveInstructorDraftStep(
  input: { admissionId: string; step: InstructorStep; form: InstructorFormState },
  deps: InstructorDraftsDeps = {},
): Promise<InstructorDraftResult> {
  const g = await gate(deps)
  if (!g.ok) return g.result
  const options = await loadInstructorFormOptions()
  if (!options.ok) return { ok: false, code: "db_error", message: options.message }
  const documents = await loadDocuments(g.supabase, input.admissionId)

  // Drafts save the current step only; the temporary password is never stored.
  const issues = validateInstructorStep(input.step, input.form, options.options, documents).filter(
    (issue) => issue.field !== "temporaryPassword",
  )
  if (input.step !== "documents" && issues.length > 0) {
    return { ok: false, code: "validation", message: issues[0].message, field: issues[0].field }
  }

  const { data, error } = await g.supabase
    .from("instructor_admission_records")
    .update(instructorFormToDb(input.form))
    .eq("id", input.admissionId)
    .eq("status", "draft")
    .select("*")
    .maybeSingle()
  if (error || !data) {
    return { ok: false, code: "db_error", message: "Could not save the draft. It may already be registered." }
  }
  return {
    ok: true,
    admissionId: input.admissionId,
    form: { ...rowToForm(data as Row), temporaryPassword: input.form.temporaryPassword, accountStatus: input.form.accountStatus },
    documents,
    message: "Draft saved.",
  }
}

function safeFileName(name: string): string {
  const base = name.trim().replace(/[^a-zA-Z0-9._-]+/g, "_").slice(0, 120)
  return base || "document"
}

export async function uploadInstructorDocument(
  formData: FormData,
  deps: InstructorDraftsDeps = {},
): Promise<InstructorDraftResult> {
  const g = await gate(deps)
  if (!g.ok) return g.result

  const admissionId = String(formData.get("admissionId") ?? "")
  const documentType = String(formData.get("documentType") ?? "")
  const file = formData.get("file")
  if (!UUID_RE.test(admissionId)) return { ok: false, code: "validation", message: "Invalid draft." }
  if (!isInstructorDocumentType(documentType)) {
    return { ok: false, code: "validation", message: "Unknown document type." }
  }
  if (!(file instanceof File) || file.size <= 0) {
    return { ok: false, code: "validation", message: "Choose a file to upload.", field: documentType }
  }
  if (file.size > MAX_UPLOAD_BYTES) {
    return { ok: false, code: "validation", message: "File must be 4 MB or smaller.", field: documentType }
  }
  if (!ALLOWED_MIME.has(file.type)) {
    return { ok: false, code: "validation", message: "File must be PDF, JPEG, PNG, or WebP.", field: documentType }
  }

  const { data: record } = await g.supabase
    .from("instructor_admission_records")
    .select("id, status")
    .eq("id", admissionId)
    .maybeSingle()
  if (!record || s(record as Row, "status") !== "draft") {
    return { ok: false, code: "conflict", message: "Documents can only be added to a draft." }
  }

  const storagePath = `instructor/${admissionId}/${documentType}/${crypto.randomUUID()}-${safeFileName(file.name)}`
  const { error: uploadError } = await g.supabase.storage
    .from(INSTRUCTOR_DOCUMENTS_BUCKET)
    .upload(storagePath, file, { contentType: file.type, upsert: false })
  if (uploadError) {
    return { ok: false, code: "storage_error", message: "Document upload failed. Try again.", field: documentType }
  }

  // One file per type except "other": replace the previous one after the new upload succeeds.
  const previous =
    documentType === "other"
      ? []
      : ((
          await g.supabase
            .from("instructor_admission_documents")
            .select("id, storage_path")
            .eq("admission_id", admissionId)
            .eq("document_type", documentType)
        ).data ?? []) as Row[]
  for (const old of previous) {
    await g.supabase.from("instructor_admission_documents").delete().eq("id", s(old, "id"))
    await g.supabase.storage.from(INSTRUCTOR_DOCUMENTS_BUCKET).remove([s(old, "storage_path")])
  }

  const { error: insertError } = await g.supabase.from("instructor_admission_documents").insert({
    admission_id: admissionId,
    document_type: documentType,
    file_name: file.name.slice(0, 200),
    storage_path: storagePath,
    mime_type: file.type,
    byte_size: file.size,
    uploaded_by: g.adminUserId,
  })
  if (insertError) {
    await g.supabase.storage.from(INSTRUCTOR_DOCUMENTS_BUCKET).remove([storagePath])
    return { ok: false, code: "db_error", message: "Document details could not be saved.", field: documentType }
  }

  const loaded = await loadInstructorDraft(admissionId, deps)
  return loaded.ok ? { ...loaded, message: "Document uploaded." } : loaded
}

export async function removeInstructorDocument(
  input: { admissionId: string; documentId: string },
  deps: InstructorDraftsDeps = {},
): Promise<InstructorDraftResult> {
  const g = await gate(deps)
  if (!g.ok) return g.result
  const { data: doc } = await g.supabase
    .from("instructor_admission_documents")
    .select("id, storage_path")
    .eq("id", input.documentId)
    .eq("admission_id", input.admissionId)
    .maybeSingle()
  if (!doc) return { ok: false, code: "not_found", message: "Document not found." }
  const { error } = await g.supabase.from("instructor_admission_documents").delete().eq("id", input.documentId)
  if (error) return { ok: false, code: "db_error", message: "Document could not be removed." }
  const path = s(doc as Row, "storage_path")
  if (PATH_RE.test(path)) await g.supabase.storage.from(INSTRUCTOR_DOCUMENTS_BUCKET).remove([path])
  const loaded = await loadInstructorDraft(input.admissionId, deps)
  return loaded.ok ? { ...loaded, message: "Document removed." } : loaded
}

export function instructorResumeStep(
  form: InstructorFormState,
  options: InstructorFormOptions,
  documents: InstructorDocumentMeta[],
): InstructorStep {
  for (const step of INSTRUCTOR_STEPS) {
    if (step === "review") return step
    const issues = validateInstructorStep(step, form, options, documents).filter(
      (issue) => issue.field !== "temporaryPassword",
    )
    if (issues.length > 0) return step
  }
  return "review"
}

export async function listInstructorDrafts(
  query: Partial<DraftListQuery> = {},
  deps: InstructorDraftsDeps = {},
): Promise<({ ok: true } & DraftPage<InstructorDraftSummary>) | { ok: false; message: string }> {
  const g = await gate(deps)
  if (!g.ok) return { ok: false, message: g.result.message }
  try {
    const { data, error } = await g.supabase
      .from("instructor_admission_records")
      .select("*")
      .eq("status", "draft")
      .order("updated_at", { ascending: false })
      .range(0, MAX_DRAFTS_READ - 1)
    if (error) return { ok: false, message: "Instructor drafts could not be loaded." }
    const rows = (data ?? []) as Row[]
    const [docsRes, options] = await Promise.all([
      rows.length
        ? g.supabase
            .from("instructor_admission_documents")
            .select("id, admission_id, document_type, file_name, storage_path, mime_type, byte_size")
            .in("admission_id", rows.map((row) => s(row, "id")))
        : Promise.resolve({ data: [] as Row[] }),
      loadInstructorFormOptions(),
    ])
    const docs = new Map<string, InstructorDocumentMeta[]>()
    for (const raw of (docsRes.data ?? []) as Row[]) {
      const list = docs.get(s(raw, "admission_id")) ?? []
      list.push(mapDocument(raw))
      docs.set(s(raw, "admission_id"), list)
    }
    const now = (deps.now ?? (() => new Date()))()
    const summaries = rows.map((row): InstructorDraftSummary => {
      const id = s(row, "id")
      const form = rowToForm(row)
      const documents = docs.get(id) ?? []
      const resumeStep = options.ok ? instructorResumeStep(form, options.options, documents) : "personal"
      const name = [form.firstName, form.lastName].map((p) => p.trim()).filter(Boolean).join(" ")
      return {
        id,
        name: name || null,
        email: form.email.trim() || null,
        resumeStep,
        completedSteps: INSTRUCTOR_STEPS.indexOf(resumeStep),
        documentCount: documents.length,
        createdAt: s(row, "created_at"),
        updatedAt: s(row, "updated_at"),
        isStale: isStaleDraft(s(row, "updated_at"), now),
      }
    })
    return { ok: true, ...pageDrafts(summaries, { ...defaultDraftQuery(), ...query }) }
  } catch {
    return { ok: false, message: "Instructor drafts could not be loaded." }
  }
}

async function deleteOne(supabase: SupabaseClient, admissionId: string): Promise<{ ok: boolean; orphans: string[] }> {
  const { data: record } = await supabase
    .from("instructor_admission_records")
    .select("id, status")
    .eq("id", admissionId)
    .maybeSingle()
  if (!record || s(record as Row, "status") !== "draft") return { ok: false, orphans: [] }
  const { data: docs } = await supabase
    .from("instructor_admission_documents")
    .select("id, storage_path")
    .eq("admission_id", admissionId)
  const orphans: string[] = []
  for (const doc of (docs ?? []) as Row[]) {
    const { error } = await supabase.from("instructor_admission_documents").delete().eq("id", s(doc, "id"))
    if (error) return { ok: false, orphans }
    const path = s(doc, "storage_path")
    const { error: storageError } = await supabase.storage.from(INSTRUCTOR_DOCUMENTS_BUCKET).remove([path])
    if (storageError) orphans.push(path)
  }
  const { error, count } = await supabase
    .from("instructor_admission_records")
    .delete({ count: "exact" })
    .eq("id", admissionId)
    .eq("status", "draft")
  return { ok: !error && count !== 0, orphans }
}

export async function deleteInstructorDraft(
  admissionId: string,
  deps: InstructorDraftsDeps = {},
): Promise<{ ok: true; message: string; orphanStoragePaths: string[] } | { ok: false; message: string }> {
  const g = await gate(deps)
  if (!g.ok) return { ok: false, message: g.result.message }
  const result = await deleteOne(g.supabase, admissionId)
  if (!result.ok) return { ok: false, message: "The draft could not be deleted." }
  return {
    ok: true,
    message: result.orphans.length
      ? "Draft deleted, but some uploaded files could not be removed from storage."
      : "Draft deleted.",
    orphanStoragePaths: result.orphans,
  }
}

export async function deleteStaleInstructorDrafts(
  deps: InstructorDraftsDeps = {},
): Promise<
  | { ok: true; deleted: number; failed: number; orphanStoragePaths: string[]; message: string }
  | { ok: false; message: string }
> {
  const g = await gate(deps)
  if (!g.ok) return { ok: false, message: g.result.message }
  const now = (deps.now ?? (() => new Date()))()
  const cutoff = new Date(now.getTime() - STALE_DRAFT_DAYS * DAY_MS).toISOString()
  const { data, error } = await g.supabase
    .from("instructor_admission_records")
    .select("id")
    .eq("status", "draft")
    .lte("updated_at", cutoff)
  if (error) return { ok: false, message: "Stale drafts could not be loaded." }
  let deleted = 0
  let failed = 0
  const orphanStoragePaths: string[] = []
  for (const row of (data ?? []) as Row[]) {
    const result = await deleteOne(g.supabase, s(row, "id"))
    if (result.ok) deleted += 1
    else failed += 1
    orphanStoragePaths.push(...result.orphans)
  }
  const parts = [`Deleted ${deleted} stale draft${deleted === 1 ? "" : "s"}.`]
  if (failed) parts.push(`${failed} could not be deleted.`)
  if (orphanStoragePaths.length) parts.push("Some uploaded files could not be removed from storage.")
  return { ok: true, deleted, failed, orphanStoragePaths, message: parts.join(" ") }
}

export { INSTRUCTOR_STEP_LABELS }
