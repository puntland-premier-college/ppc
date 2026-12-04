/**
 * Online admission applications sent from the public college website.
 * Staff with Students "view" can read them; "manage" can review, start registration or reject.
 * Session client + admin RLS; documents are shown through short-lived signed URLs.
 */

import type { SupabaseClient } from "@supabase/supabase-js"

import { ADMISSION_DOCUMENTS_BUCKET } from "@/lib/admin/student-registration/storage-paths"
import { authorizeAdminCaller, type SessionLoader } from "@/lib/provisioning/authorize"
import { createClient } from "@/lib/supabase/server"
import {
  APPLICATION_FILTERS,
  APPLICATION_STATUSES as STATUSES,
  type ApplicationDetail,
  type ApplicationFilter,
  type ApplicationListItem,
} from "@/lib/admin/online-applications-shared"

export * from "@/lib/admin/online-applications-shared"

type Row = Record<string, unknown>
type Deps = { loadSession?: SessionLoader; createSessionClient?: () => Promise<SupabaseClient> }
const s = (row: Row | null | undefined, key: string) => (row && row[key] != null ? String(row[key]) : "")

async function client(deps: Deps) {
  return (deps.createSessionClient ?? createClient)()
}

async function programMap(supabase: SupabaseClient, ids: string[]) {
  const map = new Map<string, Row>()
  if (!ids.length) return map
  const { data } = await supabase
    .from("programs")
    .select("id, code, name, departments ( name, faculties ( name ) )")
    .in("id", ids)
  for (const row of (data ?? []) as Row[]) map.set(s(row, "id"), row)
  return map
}

function toItem(r: Row, programs: Map<string, Row>): ApplicationListItem {
  const p = programs.get(s(r, "program_id")) ?? null
  return {
    id: s(r, "id"),
    reference: s(r, "reference"),
    name: [s(r, "first_name"), s(r, "middle_name"), s(r, "last_name")].filter(Boolean).join(" "),
    email: s(r, "email"),
    phone: s(r, "phone"),
    programCode: s(p, "code"),
    programName: s(p, "name"),
    admissionType: s(r, "admission_type"),
    status: s(r, "status"),
    submittedAt: s(r, "submitted_at"),
  }
}

export async function listOnlineApplications(
  filter: ApplicationFilter,
  query: string,
  deps: Deps = {},
): Promise<
  { ok: true; items: ApplicationListItem[]; counts: Record<ApplicationFilter, number> } | { ok: false; message: string }
> {
  const authz = await authorizeAdminCaller(deps.loadSession, { section: "students", level: "view" })
  if (!authz.ok) return { ok: false, message: authz.message }
  const supabase = await client(deps)
  const { data, error } = await supabase
    .from("admission_records")
    .select("id, reference, first_name, middle_name, last_name, email, phone, program_id, admission_type, status, submitted_at")
    .eq("source", "online")
    .not("submitted_at", "is", null)
    .order("submitted_at", { ascending: false })
    .range(0, 1999)
  if (error) return { ok: false, message: "Online applications could not be loaded." }
  const rows = (data ?? []) as Row[]
  const programs = await programMap(supabase, [...new Set(rows.map((r) => s(r, "program_id")).filter(Boolean))])
  const all = rows.map((r) => toItem(r, programs))
  const counts = Object.fromEntries(
    APPLICATION_FILTERS.map((f) => [f, all.filter((i) => STATUSES[f].includes(i.status)).length]),
  ) as Record<ApplicationFilter, number>
  const q = query.trim().toLowerCase()
  const items = all
    .filter((i) => STATUSES[filter].includes(i.status))
    .filter((i) => !q || `${i.reference} ${i.name} ${i.email} ${i.phone} ${i.programCode}`.toLowerCase().includes(q))
  return { ok: true, items, counts }
}

export async function getOnlineApplication(
  id: string,
  deps: Deps = {},
): Promise<{ ok: true; application: ApplicationDetail; canManage: boolean } | { ok: false; notFound?: true; message: string }> {
  const authz = await authorizeAdminCaller(deps.loadSession, { section: "students", level: "view" })
  if (!authz.ok) return { ok: false, message: authz.message }
  const manage = await authorizeAdminCaller(deps.loadSession, { section: "students", level: "manage" })
  const supabase = await client(deps)
  const { data: r } = await supabase
    .from("admission_records")
    .select("*")
    .eq("id", id)
    .eq("source", "online")
    .not("submitted_at", "is", null)
    .maybeSingle()
  if (!r) return { ok: false, notFound: true, message: "Application not found." }
  const row = r as Row
  const programs = await programMap(supabase, [s(row, "program_id")].filter(Boolean))
  const program = programs.get(s(row, "program_id")) ?? null
  const dept = program ? ((Array.isArray(program.departments) ? program.departments[0] : program.departments) as Row | null) : null
  const fac = dept ? ((Array.isArray(dept.faculties) ? dept.faculties[0] : dept.faculties) as Row | null) : null

  const { data: docs } = await supabase
    .from("admission_documents")
    .select("id, document_type, file_name, storage_path, mime_type, byte_size")
    .eq("admission_id", id)
    .order("created_at")
  const docRows = (docs ?? []) as Row[]
  const signed = docRows.length
    ? await supabase.storage.from(ADMISSION_DOCUMENTS_BUCKET).createSignedUrls(docRows.map((d) => s(d, "storage_path")), 600)
    : { data: [] as Array<{ path: string | null; signedUrl: string }> }
  const urls = new Map((signed.data ?? []).map((x) => [x.path ?? "", x.signedUrl]))

  let reviewedBy = ""
  if (s(row, "reviewed_by")) {
    const { data: p } = await supabase.from("profiles").select("full_name").eq("id", s(row, "reviewed_by")).maybeSingle()
    reviewedBy = s(p as Row | null, "full_name")
  }
  let studentNumber: string | null = null
  if (s(row, "student_user_id")) {
    const { data: sp } = await supabase
      .from("student_profiles")
      .select("student_number")
      .eq("user_id", s(row, "student_user_id"))
      .maybeSingle()
    studentNumber = s(sp as Row | null, "student_number") || null
  }

  return {
    ok: true,
    canManage: manage.ok,
    application: {
      ...toItem(row, programs),
      record: row,
      facultyName: s(fac, "name"),
      departmentName: s(dept, "name"),
      reviewNote: s(row, "review_note"),
      reviewedAt: s(row, "reviewed_at"),
      reviewedBy,
      studentNumber,
      documents: docRows.map((d) => ({
        id: s(d, "id"),
        type: s(d, "document_type"),
        fileName: s(d, "file_name"),
        mimeType: s(d, "mime_type"),
        size: Number(d.byte_size ?? 0),
        url: urls.get(s(d, "storage_path")) ?? null,
      })),
    },
  }
}

export type ReviewAction = "review" | "start" | "reject" | "reopen"
export type ReviewResult = { ok: true; message: string; redirectTo?: string } | { ok: false; message: string }

const ALLOWED_FROM: Record<ReviewAction, string[]> = {
  review: ["submitted"],
  start: ["submitted", "under_review"],
  reject: ["submitted", "under_review"],
  reopen: ["rejected"],
}
const NEXT_STATUS: Record<ReviewAction, string> = {
  review: "under_review",
  start: "draft",
  reject: "rejected",
  reopen: "under_review",
}

export async function runReviewApplication(formData: FormData, deps: Deps = {}): Promise<ReviewResult> {
  const authz = await authorizeAdminCaller(deps.loadSession, { section: "students", level: "manage" })
  if (!authz.ok) return { ok: false, message: authz.message }
  const id = String(formData.get("id") ?? "")
  const action = String(formData.get("action") ?? "") as ReviewAction
  const note = String(formData.get("note") ?? "").trim().slice(0, 1000)
  if (!/^[0-9a-f-]{36}$/i.test(id) || !(action in NEXT_STATUS)) return { ok: false, message: "Invalid request." }
  if (action === "reject" && note.length < 3) {
    return { ok: false, message: "Write a short reason for rejecting this application." }
  }

  const supabase = await client(deps)
  const { data: current } = await supabase
    .from("admission_records")
    .select("id, status")
    .eq("id", id)
    .eq("source", "online")
    .maybeSingle()
  if (!current) return { ok: false, message: "Application not found." }
  if (!ALLOWED_FROM[action].includes(s(current as Row, "status"))) {
    return { ok: false, message: "This application has already moved on. Refresh the page." }
  }

  const patch: Row = {
    status: NEXT_STATUS[action],
    reviewed_by: authz.actor.userId,
    reviewed_at: new Date().toISOString(),
  }
  if (action === "reject" || note) patch.review_note = note || null
  const { error } = await supabase
    .from("admission_records")
    .update(patch)
    .eq("id", id)
    .eq("status", s(current as Row, "status"))
  if (error) return { ok: false, message: "The application could not be updated." }

  if (action === "start") {
    return {
      ok: true,
      message: "Registration started.",
      redirectTo: `/admin/students/new?draft=${encodeURIComponent(id)}&step=admission`,
    }
  }
  return {
    ok: true,
    message:
      action === "review"
        ? "Marked as under review."
        : action === "reject"
          ? "Application rejected."
          : "Application reopened for review.",
  }
}

/** Count of new (unreviewed) online applications, for the admin home. */
export async function countNewApplications(supabase: SupabaseClient): Promise<number> {
  const { count } = await supabase
    .from("admission_records")
    .select("id", { count: "exact", head: true })
    .eq("source", "online")
    .eq("status", "submitted")
    .not("submitted_at", "is", null)
  return count ?? 0
}
