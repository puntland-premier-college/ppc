/**
 * Certificate reads with the caller's session client: RLS lets admins read all
 * certificates and a student only their own. Public verification goes through
 * the verify_certificate RPC, which returns display fields only.
 */

import type { SupabaseClient } from "@supabase/supabase-js"

import type {
  CertificateRecord,
  CertificateStatus,
  EligibleEnrollment,
  PublicVerification,
} from "@/lib/certificates/shared"
import { normalizeVerificationCode } from "@/lib/certificates/shared"
import { authorizeAdminCaller, type SessionLoader } from "@/lib/provisioning/authorize"
import { createClient } from "@/lib/supabase/server"

type Row = Record<string, unknown>
type ClientFactory = () => Promise<SupabaseClient>

const s = (v: unknown) => (typeof v === "string" ? v : v == null ? "" : String(v))
const n = (v: unknown) => {
  const x = typeof v === "number" ? v : Number.parseFloat(String(v ?? "0"))
  return Number.isFinite(x) ? x : 0
}
const one = (v: unknown): Row | null => (Array.isArray(v) ? ((v[0] as Row) ?? null) : ((v as Row) ?? null))

const CERT_SELECT =
  "id, certificate_number, verification_code, status, student_id, student_name, program_code, program_name, program_type, issued_date, completion_date, override_reason, revoked_at, revocation_reason, created_at, student_profiles ( student_number )"

export function mapCertificateRow(row: Row): CertificateRecord {
  return {
    id: s(row.id),
    number: s(row.certificate_number),
    verificationCode: s(row.verification_code),
    status: (s(row.status) === "revoked" ? "revoked" : "issued") as CertificateStatus,
    studentUserId: s(row.student_id),
    studentNumber: s(one(row.student_profiles)?.student_number),
    studentName: s(row.student_name) || "Student",
    programCode: s(row.program_code),
    programName: s(row.program_name),
    programType: s(row.program_type),
    issuedDate: s(row.issued_date),
    completionDate: s(row.completion_date) || null,
    overrideReason: s(row.override_reason) || null,
    revokedAt: s(row.revoked_at) || null,
    revocationReason: s(row.revocation_reason) || null,
    createdAt: s(row.created_at),
  }
}

export type ListResult = { ok: true; certificates: CertificateRecord[] } | { ok: false; message: string }
export type OneResult = { ok: true; certificate: CertificateRecord } | { ok: false; notFound?: boolean; message: string }

/** All certificates visible to the caller (admin: everyone; student: own, scoped by RLS and by id). */
export async function listCertificates(
  opts: { studentUserId?: string; createSessionClient?: ClientFactory } = {},
): Promise<ListResult> {
  try {
    const supabase = await (opts.createSessionClient ?? createClient)()
    let query = supabase.from("certificates").select(CERT_SELECT).order("created_at", { ascending: false })
    if (opts.studentUserId) query = query.eq("student_id", opts.studentUserId)
    const { data, error } = await query.range(0, 4999)
    if (error) return { ok: false, message: "Certificates could not be loaded." }
    return { ok: true, certificates: (data ?? []).map((r) => mapCertificateRow(r as Row)) }
  } catch {
    return { ok: false, message: "Certificates could not be loaded." }
  }
}

export async function getCertificate(
  id: string,
  opts: { createSessionClient?: ClientFactory } = {},
): Promise<OneResult> {
  if (!/^[0-9a-f-]{36}$/i.test(id)) return { ok: false, notFound: true, message: "Certificate not found." }
  try {
    const supabase = await (opts.createSessionClient ?? createClient)()
    const { data, error } = await supabase.from("certificates").select(CERT_SELECT).eq("id", id).maybeSingle()
    if (error) return { ok: false, message: "The certificate could not be loaded." }
    if (!data) return { ok: false, notFound: true, message: "Certificate not found." }
    return { ok: true, certificate: mapCertificateRow(data as Row) }
  } catch {
    return { ok: false, message: "The certificate could not be loaded." }
  }
}

/**
 * Builds the eligible list. An enrollment qualifies when it is completed, it is the
 * student's latest enrollment in that program, no open (pending/active/suspended)
 * enrollment exists in the program, and no certificate for the program is issued.
 * ("Move to next semester" also completes an enrollment; that is not graduation.)
 * Mirrors the checks in admin_issue_certificate.
 */
export function buildEligible(enrollments: Row[], issuedEnrollmentIds: Set<string>, invoices: Row[]): EligibleEnrollment[] {
  const balances = new Map<string, number>()
  for (const inv of invoices) {
    if (["cancelled", "draft"].includes(s(inv.status))) continue
    const b = n(inv.balance)
    if (b <= 0) continue
    balances.set(s(inv.student_id), (balances.get(s(inv.student_id)) ?? 0) + b)
  }
  const key = (e: Row) => `${s(e.student_id)}|${s(e.program_id)}`
  const byProgram = new Map<string, Row[]>()
  for (const e of enrollments) byProgram.set(key(e), [...(byProgram.get(key(e)) ?? []), e])
  const certified = new Set(enrollments.filter((e) => issuedEnrollmentIds.has(s(e.id))).map(key))

  const qualifies = (e: Row) => {
    if (s(e.status) !== "completed" || certified.has(key(e))) return false
    return !(byProgram.get(key(e)) ?? []).some(
      (o) =>
        s(o.id) !== s(e.id) &&
        (["pending", "active", "suspended"].includes(s(o.status)) ||
          (s(o.status) === "completed" && s(o.enrollment_date) > s(e.enrollment_date))),
    )
  }

  return enrollments
    .filter(qualifies)
    .map((e) => {
      const sp = one(e.student_profiles)
      const program = one(e.programs)
      return {
        enrollmentId: s(e.id),
        studentUserId: s(e.student_id),
        studentNumber: s(sp?.student_number),
        studentName: s(one(sp?.profiles)?.full_name) || s(sp?.student_number) || "Student",
        studentArchived: s(sp?.status) === "archived",
        programCode: s(program?.code),
        programName: s(program?.name),
        completedAt: s(e.completed_at) || null,
        balance: Math.round((balances.get(s(e.student_id)) ?? 0) * 100) / 100,
      }
    })
    .sort((a, b) => a.studentName.localeCompare(b.studentName))
}

export type AdminCertificatesData = {
  certificates: CertificateRecord[]
  eligible: EligibleEnrollment[]
}

export async function getAdminCertificatesData(
  deps: { loadSession?: SessionLoader; createSessionClient?: ClientFactory } = {},
): Promise<{ ok: true; data: AdminCertificatesData } | { ok: false; message: string }> {
  const authz = await authorizeAdminCaller(deps.loadSession, { section: "certificates", level: "view" })
  if (!authz.ok) return { ok: false, message: authz.message }
  try {
    const supabase = await (deps.createSessionClient ?? createClient)()
    const [certs, enr, inv, issuedRows] = await Promise.all([
      listCertificates({ createSessionClient: async () => supabase }),
      supabase
        .from("enrollments")
        .select(
          "id, student_id, program_id, status, enrollment_date, completed_at, programs ( code, name ), student_profiles ( student_number, status, profiles ( full_name ) )",
        )
        .range(0, 19999),
      supabase.from("invoices").select("student_id, balance, status").gt("balance", 0).range(0, 9999),
      supabase.from("certificates").select("enrollment_id").eq("status", "issued").range(0, 9999),
    ])
    if (!certs.ok) return { ok: false, message: certs.message }
    if (enr.error || inv.error || issuedRows.error) {
      return { ok: false, message: "Completed enrollments could not be loaded." }
    }
    const issued = new Set((issuedRows.data ?? []).map((r) => s((r as Row).enrollment_id)))
    return {
      ok: true,
      data: {
        certificates: certs.certificates,
        eligible: buildEligible((enr.data ?? []) as Row[], issued, (inv.data ?? []) as Row[]),
      },
    }
  } catch {
    return { ok: false, message: "Certificates could not be loaded." }
  }
}

/** Public check by verification code. Never throws; null means "no such certificate". */
export async function verifyCertificateCode(
  raw: string,
  createSessionClient: ClientFactory = createClient,
): Promise<{ ok: true; result: PublicVerification | null; code: string | null } | { ok: false; message: string }> {
  const code = normalizeVerificationCode(raw)
  if (!code) return { ok: true, result: null, code: null }
  try {
    const supabase = await createSessionClient()
    const { data, error } = await supabase.rpc("verify_certificate", { p_code: code })
    if (error) return { ok: false, message: "Verification is unavailable right now. Please try again later." }
    if (!data) return { ok: true, result: null, code }
    const row = data as Row
    return {
      ok: true,
      code,
      result: {
        certificateNumber: s(row.certificateNumber),
        studentName: s(row.studentName),
        programCode: s(row.programCode),
        programName: s(row.programName),
        programType: s(row.programType),
        issuedDate: s(row.issuedDate),
        completionDate: s(row.completionDate) || null,
        status: s(row.status) === "revoked" ? "revoked" : "issued",
        revokedAt: s(row.revokedAt) || null,
      },
    }
  } catch {
    return { ok: false, message: "Verification is unavailable right now. Please try again later." }
  }
}
