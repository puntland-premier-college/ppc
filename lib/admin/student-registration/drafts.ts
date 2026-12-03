/**
 * Admin list + delete for unfinished admission drafts.
 * Session client only (admin RLS); never service_role.
 */

import type { SupabaseClient } from "@supabase/supabase-js"

import { loadRegistrationFormOptions } from "@/lib/admin/student-registration/options"
import { removeStorageAfterMetadataDelete } from "@/lib/admin/student-registration/orphan-storage"
import {
  ADMISSION_STEPS,
  emptyAdmissionFormState,
  type AdmissionDocumentMeta,
  type AdmissionFormState,
  type AdmissionStep,
  type RegistrationFormOptions,
} from "@/lib/admin/student-registration/types"
import { rowToFormState, validateStep } from "@/lib/admin/student-registration/validate"
import { authorizeAdminCaller, type SessionLoader } from "@/lib/provisioning/authorize"
import { createClient } from "@/lib/supabase/server"

import {
  DRAFT_SORTS,
  DRAFTS_PAGE_SIZE,
  STALE_DRAFT_DAYS,
  type AdmissionDraftSummary,
  type DraftSort,
} from "@/lib/admin/student-registration/draft-types"

export {
  DRAFT_SORT_LABELS,
  DRAFT_SORTS,
  DRAFTS_PAGE_SIZE,
  STALE_DRAFT_DAYS,
  type AdmissionDraftSummary,
  type DraftSort,
} from "@/lib/admin/student-registration/draft-types"

/** Upper bound on drafts read at once. Progress is computed per draft, so sorting happens in memory. */
const MAX_DRAFTS_READ = 2000
const DAY_MS = 24 * 60 * 60 * 1000

export type DraftListQuery = {
  search: string
  sort: DraftSort
  /** 1-based. */
  page: number
  pageSize: number
  staleOnly: boolean
}

/** Fields the list needs; student and instructor draft summaries both have them. */
export type DraftListItem = {
  name: string | null
  email: string | null
  completedSteps: number
  updatedAt: string
  isStale: boolean
}

export type DraftPage<T extends DraftListItem = AdmissionDraftSummary> = {
  drafts: T[]
  /** Drafts matching the search/filter (before paging). */
  total: number
  /** Every draft, regardless of search/filter. */
  allCount: number
  /** Stale drafts, regardless of search/filter. */
  staleCount: number
  page: number
  pageCount: number
}

export type ListDraftsResult = ({ ok: true } & DraftPage) | { ok: false; message: string }

export type DeleteDraftResult =
  | { ok: true; message: string; orphanStoragePaths: string[] }
  | { ok: false; code: "forbidden" | "not_found" | "conflict" | "db_error"; message: string }

export type DeleteStaleResult =
  | { ok: true; deleted: number; failed: number; orphanStoragePaths: string[]; message: string }
  | { ok: false; message: string }

export type DraftsDeps = {
  loadSession?: SessionLoader
  createSessionClient?: () => Promise<SupabaseClient>
  loadOptions?: typeof loadRegistrationFormOptions
  removeStorage?: (path: string) => Promise<{ removed: true } | { removed: false; orphanPath: string }>
  now?: () => Date
}

export function defaultDraftQuery(): DraftListQuery {
  return { search: "", sort: "updated_desc", page: 1, pageSize: DRAFTS_PAGE_SIZE, staleOnly: false }
}

function first(value: string | string[] | undefined): string {
  return (Array.isArray(value) ? value[0] : value)?.trim() ?? ""
}

/** URL search params → query. Unknown values fall back to defaults instead of erroring. */
export function parseDraftListQuery(params: Record<string, string | string[] | undefined>): DraftListQuery {
  const query = defaultDraftQuery()
  query.search = first(params.q).slice(0, 100)
  const sort = first(params.sort)
  if ((DRAFT_SORTS as readonly string[]).includes(sort)) query.sort = sort as DraftSort
  const page = Number(first(params.page))
  if (Number.isInteger(page) && page > 0) query.page = page
  query.staleOnly = first(params.stale) === "1"
  return query
}

/**
 * First wizard step that still has a problem. The temporary password is never
 * stored, so it is ignored here; the wizard asks for it again on that step.
 */
export function resumeStepFor(
  form: AdmissionFormState,
  options: RegistrationFormOptions,
  documents: AdmissionDocumentMeta[],
): AdmissionStep {
  for (const step of ADMISSION_STEPS) {
    if (step === "review") return step
    const issues = validateStep(step, form, options, documents).filter(
      (issue) => issue.field !== "temporaryPassword",
    )
    if (issues.length > 0) return step
  }
  return "review"
}

export function isStaleDraft(updatedAt: string, now: Date): boolean {
  const updated = new Date(updatedAt).getTime()
  if (Number.isNaN(updated)) return false
  return now.getTime() - updated >= STALE_DRAFT_DAYS * DAY_MS
}

/** Search (every word must match name or email), stale filter, sort, then one page. */
export function pageDrafts<T extends DraftListItem>(all: readonly T[], query: DraftListQuery): DraftPage<T> {
  const words = query.search.toLowerCase().split(/\s+/).filter(Boolean)
  let matched = all.filter((draft) => {
    if (query.staleOnly && !draft.isStale) return false
    if (words.length === 0) return true
    const haystack = `${draft.name ?? ""} ${draft.email ?? ""}`.toLowerCase()
    return words.every((word) => haystack.includes(word))
  })

  const byUpdated = (a: T, b: T) =>
    a.updatedAt.localeCompare(b.updatedAt)
  matched = [...matched].sort((a, b) => {
    switch (query.sort) {
      case "updated_asc":
        return byUpdated(a, b)
      case "progress_desc":
        return b.completedSteps - a.completedSteps || byUpdated(b, a)
      case "progress_asc":
        return a.completedSteps - b.completedSteps || byUpdated(b, a)
      default:
        return byUpdated(b, a)
    }
  })

  const pageCount = Math.max(1, Math.ceil(matched.length / query.pageSize))
  const page = Math.min(Math.max(1, query.page), pageCount)
  const start = (page - 1) * query.pageSize
  return {
    drafts: matched.slice(start, start + query.pageSize),
    total: matched.length,
    allCount: all.length,
    staleCount: all.filter((draft) => draft.isStale).length,
    page,
    pageCount,
  }
}

function str(value: unknown): string {
  return typeof value === "string" ? value : ""
}

async function loadDraftSummaries(
  supabase: SupabaseClient,
  deps: DraftsDeps,
): Promise<AdmissionDraftSummary[] | null> {
  const { data, error } = await supabase
    .from("admission_records")
    .select("*")
    .eq("status", "draft")
    .order("updated_at", { ascending: false })
    .range(0, MAX_DRAFTS_READ - 1)
  if (error) return null
  const rows = (data ?? []) as Record<string, unknown>[]
  if (rows.length === 0) return []

  const ids = rows.map((row) => str(row.id))
  const [docsRes, optionsRes] = await Promise.all([
    supabase
      .from("admission_documents")
      .select("id, admission_id, document_type, file_name, storage_path, mime_type, byte_size")
      .in("admission_id", ids),
    (deps.loadOptions ?? loadRegistrationFormOptions)(),
  ])

  const docsByAdmission = new Map<string, AdmissionDocumentMeta[]>()
  for (const raw of (docsRes.data ?? []) as Record<string, unknown>[]) {
    const list = docsByAdmission.get(str(raw.admission_id)) ?? []
    list.push({
      id: str(raw.id),
      documentType: str(raw.document_type) as AdmissionDocumentMeta["documentType"],
      fileName: str(raw.file_name),
      storagePath: str(raw.storage_path),
      mimeType: str(raw.mime_type),
      byteSize: Number(raw.byte_size ?? 0),
    })
    docsByAdmission.set(str(raw.admission_id), list)
  }

  const now = (deps.now ?? (() => new Date()))()
  return rows.map((row): AdmissionDraftSummary => {
    const id = str(row.id)
    const form: AdmissionFormState = {
      ...emptyAdmissionFormState(),
      ...rowToFormState(row),
      temporaryPassword: "",
    }
    const documents = docsByAdmission.get(id) ?? []
    // Without options the admission step can't be checked; fall back to the start.
    const resumeStep = optionsRes.ok ? resumeStepFor(form, optionsRes.options, documents) : "personal"
    const name = [form.firstName, form.lastName].map((part) => part.trim()).filter(Boolean).join(" ")
    const updatedAt = str(row.updated_at)
    return {
      id,
      name: name || null,
      email: form.email.trim() || null,
      resumeStep,
      completedSteps: ADMISSION_STEPS.indexOf(resumeStep),
      documentCount: documents.length,
      createdAt: str(row.created_at),
      updatedAt,
      isStale: isStaleDraft(updatedAt, now),
    }
  })
}

export async function listAdmissionDrafts(
  query: Partial<DraftListQuery> = {},
  deps: DraftsDeps = {},
): Promise<ListDraftsResult> {
  const authz = await authorizeAdminCaller(deps.loadSession, { section: "students", level: "manage" })
  if (!authz.ok) return { ok: false, message: authz.message }

  try {
    const supabase = await (deps.createSessionClient ?? createClient)()
    const summaries = await loadDraftSummaries(supabase, deps)
    if (!summaries) return { ok: false, message: "Registration drafts could not be loaded." }
    return { ok: true, ...pageDrafts(summaries, { ...defaultDraftQuery(), ...query }) }
  } catch {
    return { ok: false, message: "Registration drafts could not be loaded." }
  }
}

type RemoveStorage = NonNullable<DraftsDeps["removeStorage"]>

/** Documents first (FK is ON DELETE RESTRICT), then their files, then the draft row. */
async function deleteDraftWithClient(
  supabase: SupabaseClient,
  admissionId: string,
  removeStorage: RemoveStorage,
): Promise<DeleteDraftResult> {
  const { data: record } = await supabase
    .from("admission_records")
    .select("id, status")
    .eq("id", admissionId)
    .maybeSingle()
  if (!record) return { ok: false, code: "not_found", message: "Draft not found." }
  if (str((record as { status?: unknown }).status) !== "draft") {
    return {
      ok: false,
      code: "conflict",
      message: "Only drafts can be deleted. This admission has already moved past draft.",
    }
  }

  const { data: docs, error: docsError } = await supabase
    .from("admission_documents")
    .select("id, storage_path")
    .eq("admission_id", admissionId)
  if (docsError) {
    return { ok: false, code: "db_error", message: "The draft's documents could not be loaded." }
  }

  const orphanStoragePaths: string[] = []
  for (const doc of (docs ?? []) as Record<string, unknown>[]) {
    const { error } = await supabase.from("admission_documents").delete().eq("id", str(doc.id))
    if (error) {
      return { ok: false, code: "db_error", message: "A draft document could not be removed." }
    }
    const storage = await removeStorage(str(doc.storage_path))
    if (!storage.removed) orphanStoragePaths.push(storage.orphanPath)
  }

  const { error: deleteError, count } = await supabase
    .from("admission_records")
    .delete({ count: "exact" })
    .eq("id", admissionId)
    .eq("status", "draft")
  if (deleteError || count === 0) {
    return { ok: false, code: "db_error", message: "The draft could not be deleted." }
  }

  return {
    ok: true,
    message:
      orphanStoragePaths.length > 0
        ? "Draft deleted, but some uploaded files could not be removed from storage."
        : "Draft deleted.",
    orphanStoragePaths,
  }
}

/**
 * Deletes a draft and its uploaded documents. Registered admissions are refused
 * here and by RLS. A failed Storage delete is reported as an orphan path.
 */
export async function deleteAdmissionDraft(
  admissionId: string,
  deps: DraftsDeps = {},
): Promise<DeleteDraftResult> {
  const authz = await authorizeAdminCaller(deps.loadSession, { section: "students", level: "manage" })
  if (!authz.ok) return { ok: false, code: "forbidden", message: authz.message }

  try {
    const supabase = await (deps.createSessionClient ?? createClient)()
    return await deleteDraftWithClient(
      supabase,
      admissionId,
      deps.removeStorage ?? removeStorageAfterMetadataDelete,
    )
  } catch {
    return { ok: false, code: "db_error", message: "The draft could not be deleted." }
  }
}

/** Deletes every draft untouched for STALE_DRAFT_DAYS or more. Runs only when an admin asks. */
export async function deleteStaleAdmissionDrafts(deps: DraftsDeps = {}): Promise<DeleteStaleResult> {
  const authz = await authorizeAdminCaller(deps.loadSession, { section: "students", level: "manage" })
  if (!authz.ok) return { ok: false, message: authz.message }

  try {
    const supabase = await (deps.createSessionClient ?? createClient)()
    const now = (deps.now ?? (() => new Date()))()
    const cutoff = new Date(now.getTime() - STALE_DRAFT_DAYS * DAY_MS).toISOString()
    const { data, error } = await supabase
      .from("admission_records")
      .select("id")
      .eq("status", "draft")
      .lte("updated_at", cutoff)
      .range(0, MAX_DRAFTS_READ - 1)
    if (error) return { ok: false, message: "Stale drafts could not be loaded." }

    const removeStorage = deps.removeStorage ?? removeStorageAfterMetadataDelete
    let deleted = 0
    let failed = 0
    const orphanStoragePaths: string[] = []
    for (const row of (data ?? []) as Record<string, unknown>[]) {
      const result = await deleteDraftWithClient(supabase, str(row.id), removeStorage)
      if (result.ok) {
        deleted += 1
        orphanStoragePaths.push(...result.orphanStoragePaths)
      } else {
        failed += 1
      }
    }

    const parts = [`Deleted ${deleted} stale draft${deleted === 1 ? "" : "s"}.`]
    if (failed > 0) parts.push(`${failed} could not be deleted.`)
    if (orphanStoragePaths.length > 0) parts.push("Some uploaded files could not be removed from storage.")
    return { ok: true, deleted, failed, orphanStoragePaths, message: parts.join(" ") }
  } catch {
    return { ok: false, message: "Stale drafts could not be deleted." }
  }
}
