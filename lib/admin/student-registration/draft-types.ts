/**
 * Draft list constants and types shared by server code and client components.
 * Keep this file free of server-only imports so client bundles can use it.
 */

import type { AdmissionStep } from "@/lib/admin/student-registration/types"

/** A draft untouched for this many days is flagged "stale". Nothing is deleted automatically. */
export const STALE_DRAFT_DAYS = 30
export const DRAFTS_PAGE_SIZE = 20
/** How many drafts the Students page shows before pointing to the full drafts page. */
export const DRAFTS_PREVIEW_LIMIT = 3

export type AdmissionDraftSummary = {
  id: string
  /** "First Last", or null when the admin has not typed a name yet. */
  name: string | null
  email: string | null
  /** First step that still fails validation: where "Continue" should open. */
  resumeStep: AdmissionStep
  /** Steps before resumeStep (0–7). */
  completedSteps: number
  documentCount: number
  createdAt: string
  updatedAt: string
  /** Untouched for STALE_DRAFT_DAYS or more. */
  isStale: boolean
}

export const DRAFT_SORTS = ["updated_desc", "updated_asc", "progress_desc", "progress_asc"] as const
export type DraftSort = (typeof DRAFT_SORTS)[number]

export const DRAFT_SORT_LABELS: Record<DraftSort, string> = {
  updated_desc: "Recently updated",
  updated_asc: "Oldest first",
  progress_desc: "Most complete",
  progress_asc: "Least complete",
}
