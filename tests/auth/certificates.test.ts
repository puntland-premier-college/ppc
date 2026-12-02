import type { SupabaseClient } from "@supabase/supabase-js"
import { describe, expect, it } from "vitest"

import { runIssueCertificate, runRevokeCertificate } from "@/lib/admin/certificate-mutations"
import type { PortalSession } from "@/lib/auth/access"
import { buildEligible, mapCertificateRow, verifyCertificateCode } from "@/lib/certificates/certificates"
import { awardLabel, formatLongDate, normalizeVerificationCode } from "@/lib/certificates/shared"

const ENR = "a25c57a0-46cb-4129-87fe-7b2c22e9fb92"
const CERT = "c2a91cdd-1764-44d4-b667-1857ff62eea7"

function session(roles: PortalSession["roles"]): PortalSession {
  return { userId: "u-admin", email: "a@x.test", roles, displayName: "A", initials: "A", mustChangePassword: false }
}
const admin = { loadSession: async () => session(["admin"]) }
const student = { loadSession: async () => session(["student"]) }

type Call = { name: string; args: unknown }
function rpcClient(calls: Call[], result: { data?: unknown; error?: { code?: string; message?: string } | null } = {}) {
  return async () =>
    ({
      rpc(name: string, args: unknown) {
        calls.push({ name, args })
        return Promise.resolve({ data: result.data ?? null, error: result.error ?? null })
      },
    }) as unknown as SupabaseClient
}
function fd(values: Record<string, string>) {
  const f = new FormData()
  for (const [k, v] of Object.entries(values)) f.set(k, v)
  return f
}

describe("certificate helpers", () => {
  it("normalizes verification codes", () => {
    expect(normalizeVerificationCode("b88f755b4c5a")).toBe("B88F-755B-4C5A")
    expect(normalizeVerificationCode(" B88F-755B 4C5A ")).toBe("B88F-755B-4C5A")
    expect(normalizeVerificationCode("short")).toBeNull()
    expect(normalizeVerificationCode(null)).toBeNull()
  })

  it("labels awards and formats dates without timezone drift", () => {
    expect(awardLabel("diploma")).toBe("Diploma")
    expect(awardLabel("bachelor")).toBe("Bachelor's Degree")
    expect(awardLabel("short_course")).toBe("Certificate of Completion")
    expect(formatLongDate("2026-12-02")).toBe("2 December 2026")
    expect(formatLongDate(null)).toBe("—")
  })

  it("maps rows with snapshots and revocation", () => {
    const c = mapCertificateRow({
      id: CERT,
      certificate_number: "PPC-CERT-2026-000001",
      verification_code: "B88F-755B-4C5A",
      status: "revoked",
      student_id: "s1",
      student_name: "Amina Ali",
      program_code: "DIT",
      program_name: "Diploma in IT",
      program_type: "diploma",
      issued_date: "2026-12-02",
      revoked_at: "2026-12-03T08:00:00Z",
      revocation_reason: "Name misspelled",
      student_profiles: [{ student_number: "PPC-2026-014" }],
    })
    expect(c).toMatchObject({ status: "revoked", studentNumber: "PPC-2026-014", studentName: "Amina Ali", revocationReason: "Name misspelled" })
  })
})

describe("eligible enrollments", () => {
  const sp = (n: string) => ({ student_number: n, status: "active", profiles: { full_name: n } })
  const rows = [
    // s1 moved to semester 2: semester-1 enrollment is completed but not graduation.
    { id: "e1", student_id: "s1", program_id: "p", status: "completed", enrollment_date: "2026-01-01", student_profiles: sp("S1") },
    { id: "e2", student_id: "s1", program_id: "p", status: "active", enrollment_date: "2026-06-01", student_profiles: sp("S1") },
    // s2 finished: two completed, only the latest qualifies.
    { id: "e3", student_id: "s2", program_id: "p", status: "completed", enrollment_date: "2026-01-01", student_profiles: sp("S2") },
    { id: "e4", student_id: "s2", program_id: "p", status: "completed", enrollment_date: "2026-06-01", student_profiles: sp("S2") },
    // s3 finished and already certified.
    { id: "e5", student_id: "s3", program_id: "p", status: "completed", enrollment_date: "2026-06-01", student_profiles: sp("S3") },
  ]

  it("lists only the final completed enrollment of programs without a certificate", () => {
    const eligible = buildEligible(rows, new Set(["e5"]), [
      { student_id: "s2", balance: 40, status: "overdue" },
      { student_id: "s2", balance: 99, status: "cancelled" },
    ])
    expect(eligible.map((e) => e.enrollmentId)).toEqual(["e4"])
    expect(eligible[0]?.balance).toBe(40)
  })
})

describe("issue certificate", () => {
  it("rejects non-admins before calling the database", async () => {
    const calls: Call[] = []
    const r = await runIssueCertificate(fd({ enrollmentId: ENR }), { ...student, createSessionClient: rpcClient(calls) })
    expect(r.ok).toBe(false)
    expect(calls).toHaveLength(0)
  })

  it("validates the enrollment id and date", async () => {
    const calls: Call[] = []
    const deps = { ...admin, createSessionClient: rpcClient(calls) }
    expect((await runIssueCertificate(fd({ enrollmentId: "nope" }), deps)).ok).toBe(false)
    expect((await runIssueCertificate(fd({ enrollmentId: ENR, issuedDate: "02/12/2026" }), deps)).ok).toBe(false)
    expect(calls).toHaveLength(0)
  })

  it("issues through the admin RPC and reports overrides", async () => {
    const calls: Call[] = []
    const r = await runIssueCertificate(fd({ enrollmentId: ENR, issuedDate: "2026-12-02", overrideReason: "Payment plan" }), {
      ...admin,
      createSessionClient: rpcClient(calls, { data: { id: CERT, certificateNumber: "PPC-CERT-2026-000001", overridden: true } }),
    })
    expect(calls[0]).toEqual({
      name: "admin_issue_certificate",
      args: { p_enrollment_id: ENR, p_issued_date: "2026-12-02", p_override_reason: "Payment plan" },
    })
    expect(r).toMatchObject({ ok: true, id: CERT })
    expect(r.ok && r.message).toContain("override")
  })

  it("passes readable database rule messages through", async () => {
    const r = await runIssueCertificate(fd({ enrollmentId: ENR }), {
      ...admin,
      createSessionClient: rpcClient([], {
        error: { code: "P0001", message: "Student has an outstanding balance of USD 50.00. Give an override reason (at least 5 characters) to issue anyway." },
      }),
    })
    expect(r.ok).toBe(false)
    expect(!r.ok && r.message).toContain("outstanding balance")
  })

  it("hides internal database errors", async () => {
    const r = await runIssueCertificate(fd({ enrollmentId: ENR }), {
      ...admin,
      createSessionClient: rpcClient([], { error: { code: "23505", message: "duplicate key value violates unique constraint" } }),
    })
    expect(!r.ok && r.message).toBe("The certificate could not be issued.")
  })
})

describe("revoke certificate", () => {
  it("requires a reason of at least 5 characters", async () => {
    const calls: Call[] = []
    const r = await runRevokeCertificate(fd({ certificateId: CERT, reason: "typo" }), { ...admin, createSessionClient: rpcClient(calls) })
    expect(r.ok).toBe(false)
    expect(calls).toHaveLength(0)
  })

  it("revokes through the admin RPC", async () => {
    const calls: Call[] = []
    const r = await runRevokeCertificate(fd({ certificateId: CERT, reason: "Name misspelled" }), {
      ...admin,
      createSessionClient: rpcClient(calls, { data: { certificateNumber: "PPC-CERT-2026-000001" } }),
    })
    expect(r.ok).toBe(true)
    expect(calls[0]).toEqual({ name: "admin_revoke_certificate", args: { p_certificate_id: CERT, p_reason: "Name misspelled" } })
  })
})

describe("public verification", () => {
  it("does not call the database for malformed codes", async () => {
    const calls: Call[] = []
    const r = await verifyCertificateCode("abc", rpcClient(calls))
    expect(r).toEqual({ ok: true, result: null, code: null })
    expect(calls).toHaveLength(0)
  })

  it("normalizes the code and maps the result", async () => {
    const calls: Call[] = []
    const r = await verifyCertificateCode(
      "b88f755b4c5a",
      rpcClient(calls, {
        data: { certificateNumber: "PPC-CERT-2026-000001", studentName: "Amina", programType: "diploma", status: "issued", issuedDate: "2026-12-02" },
      }),
    )
    expect(calls[0]).toEqual({ name: "verify_certificate", args: { p_code: "B88F-755B-4C5A" } })
    expect(r.ok && r.result?.status).toBe("issued")
  })
})
