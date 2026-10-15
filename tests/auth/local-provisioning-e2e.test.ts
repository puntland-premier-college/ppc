/**
 * Local Supabase end-to-end provisioning test (mutating).
 *
 * Default: skipped (no Auth/DB writes).
 *
 * Manual run (PowerShell session only — never persist these in .env / .env.local):
 *   # Docker Desktop running + `pnpm dlx supabase start`
 *   $env:PPC_ALLOW_LOCAL_PROVISIONING_E2E = 'local-only'
 *   $env:PPC_ALLOW_ACCOUNT_PROVISIONING = 'server'
 *   $env:SUPABASE_URL = 'http://127.0.0.1:54321'
 *   $env:SUPABASE_SERVICE_ROLE_KEY = '<unquoted SERVICE_ROLE_KEY from local supabase status -o env>'
 *   # optional: $env:PPC_E2E_PROVISION_PASSWORD = '<min-8-chars>'
 *   pnpm test:auth:provisioning:local
 *
 * Safety:
 * - Target URL forced to http://127.0.0.1:54321
 * - Hosted service-role JWT (matching NEXT_PUBLIC project ref) is refused
 * - No secrets printed
 */

import { readFileSync, readdirSync, statSync } from "node:fs"
import { join } from "node:path"
import { afterAll, beforeAll, describe, expect, it } from "vitest"

import {
  provisionAccount,
  provisionInstructor,
  provisionStudent,
} from "@/lib/provisioning/service"
import {
  adminPortalSession,
  assertInstructorGraph,
  assertLocalApiReachable,
  assertServiceRoleJwtIsNotHosted,
  assertStudentGraph,
  cleanupByEmail,
  cleanupProvisionedUser,
  createFailingSpecializedClient,
  createLocalProvisioningAdminClient,
  E2E_CODES,
  e2eTemporaryPassword,
  isLocalProvisioningE2EOptIn,
  LOCAL_PROVISIONING_E2E_FLAG,
  loadLocalProvisioningE2EEnv,
  nonAdminPortalSession,
} from "@/tests/auth/helpers/local-provisioning-e2e"
import type { SupabaseClient } from "@supabase/supabase-js"

const ROOT = join(__dirname, "../..")
const allowed = isLocalProvisioningE2EOptIn()

function fakeJwt(payload: Record<string, unknown>): string {
  const header = Buffer.from(JSON.stringify({ alg: "HS256", typ: "JWT" })).toString(
    "base64url",
  )
  const body = Buffer.from(JSON.stringify(payload)).toString("base64url")
  return `${header}.${body}.sig`
}

describe.runIf(!allowed)("local provisioning E2E (skipped)", () => {
  it(`refuses mutation until ${LOCAL_PROVISIONING_E2E_FLAG}=local-only`, () => {
    expect(allowed).toBe(false)
  })

  it("documents that the browser client never references the service-role key", () => {
    const clientSrc = readFileSync(join(ROOT, "lib/supabase/client.ts"), "utf8")
    expect(clientSrc).not.toMatch(/SUPABASE_SERVICE_ROLE_KEY/)
  })

  it("fails closed on hosted-looking service-role JWTs", () => {
    const hosted = fakeJwt({
      role: "service_role",
      iss: "supabase",
      ref: "abcdefghijabcdefghij",
    })
    expect(() =>
      assertServiceRoleJwtIsNotHosted(hosted, "abcdefghijabcdefghij"),
    ).toThrow(/hosted/i)

    const localDemo = fakeJwt({ role: "service_role", iss: "supabase-demo" })
    expect(() => assertServiceRoleJwtIsNotHosted(localDemo, null)).not.toThrow()
  })

  it("documents that cloud selector is refused by the E2E loader", () => {
    const src = readFileSync(
      join(ROOT, "tests/auth/helpers/local-provisioning-e2e.ts"),
      "utf8",
    )
    expect(src).toMatch(/PPC_SUPABASE_ENV=cloud/)
    expect(src).toMatch(/LOCAL_SUPABASE_SERVICE_ROLE_KEY/)
  })
})

describe.runIf(allowed)("local provisioning E2E", () => {
  const created: { userId?: string; role: "student" | "instructor" }[] = []
  let admin: SupabaseClient
  let password: string
  let ready = false

  beforeAll(async () => {
    // Fail closed before any mutating calls.
    await assertLocalApiReachable("http://127.0.0.1:54321")
    loadLocalProvisioningE2EEnv()
    admin = createLocalProvisioningAdminClient()
    password = e2eTemporaryPassword()
    expect(process.env.SUPABASE_URL).toBe("http://127.0.0.1:54321")
    expect(process.env.PPC_ALLOW_ACCOUNT_PROVISIONING).toBe("server")
    ready = true
  })

  afterAll(async () => {
    if (!ready || !admin) return
    for (const row of created.splice(0)) {
      await cleanupProvisionedUser(admin, row.userId, row.role)
    }
    await cleanupByEmail(admin, E2E_CODES.studentEmail, "student")
    await cleanupByEmail(admin, E2E_CODES.instructorEmail, "instructor")
    await cleanupByEmail(admin, E2E_CODES.compensationEmail, "student")
  })

  it("rejects anonymous and non-admin before privileged writes", async () => {
    expect(ready).toBe(true)
    const anon = await provisionStudent(
      {
        email: E2E_CODES.studentEmail,
        fullName: "E2E Student",
        studentNumber: E2E_CODES.studentNumber,
        temporaryPassword: password,
      },
      {
        loadSession: async () => null,
        createAdminClient: () => admin,
      },
    )
    expect(anon.ok).toBe(false)
    if (!anon.ok) expect(anon.code).toBe("forbidden")

    const studentCaller = await provisionInstructor(
      {
        email: E2E_CODES.instructorEmail,
        fullName: "E2E Instructor",
        instructorNumber: E2E_CODES.instructorNumber,
        temporaryPassword: password,
      },
      {
        loadSession: async () => nonAdminPortalSession("student"),
        createAdminClient: () => admin,
      },
    )
    expect(studentCaller.ok).toBe(false)
    if (!studentCaller.ok) expect(studentCaller.code).toBe("forbidden")
  })

  it("provisions a local student and verifies Auth + DB graph", async () => {
    expect(ready).toBe(true)
    await cleanupByEmail(admin, E2E_CODES.studentEmail, "student")

    const result = await provisionStudent(
      {
        email: E2E_CODES.studentEmail,
        fullName: "E2E Provision Student",
        studentNumber: E2E_CODES.studentNumber,
        temporaryPassword: password,
        city: "Garowe",
        country: "Somalia",
        status: "active",
      },
      {
        loadSession: async () => adminPortalSession(),
        createAdminClient: () => admin,
      },
    )

    expect(result.ok).toBe(true)
    if (!result.ok) return
    created.push({ userId: result.userId, role: "student" })
    expect(result.email).toBe(E2E_CODES.studentEmail)
    await assertStudentGraph(admin, result.userId, E2E_CODES.studentNumber)
  })

  it("provisions a local instructor and verifies Auth + DB graph", async () => {
    expect(ready).toBe(true)
    await cleanupByEmail(admin, E2E_CODES.instructorEmail, "instructor")

    const result = await provisionInstructor(
      {
        email: E2E_CODES.instructorEmail,
        fullName: "E2E Provision Instructor",
        instructorNumber: E2E_CODES.instructorNumber,
        temporaryPassword: password,
        specialization: "E2E Specialization",
        status: "active",
      },
      {
        loadSession: async () => adminPortalSession(),
        createAdminClient: () => admin,
      },
    )

    expect(result.ok).toBe(true)
    if (!result.ok) return
    created.push({ userId: result.userId, role: "instructor" })
    expect(result.email).toBe(E2E_CODES.instructorEmail)
    await assertInstructorGraph(
      admin,
      result.userId,
      E2E_CODES.instructorNumber,
    )
  })

  it("rejects duplicate email and duplicate official numbers", async () => {
    expect(ready).toBe(true)
    const dupEmail = await provisionStudent(
      {
        email: E2E_CODES.studentEmail,
        fullName: "E2E Dup Email",
        studentNumber: "PPC-2099-999",
        temporaryPassword: password,
      },
      {
        loadSession: async () => adminPortalSession(),
        createAdminClient: () => admin,
      },
    )
    expect(dupEmail.ok).toBe(false)
    if (!dupEmail.ok) expect(dupEmail.code).toBe("duplicate_email")

    const dupNumber = await provisionStudent(
      {
        email: "e2e-provision-student-dupnum@example.test",
        fullName: "E2E Dup Number",
        studentNumber: E2E_CODES.studentNumber,
        temporaryPassword: password,
      },
      {
        loadSession: async () => adminPortalSession(),
        createAdminClient: () => admin,
      },
    )
    expect(dupNumber.ok).toBe(false)
    if (!dupNumber.ok) expect(dupNumber.code).toBe("duplicate_number")
  })

  it("compensates when specialized profile insert fails after Auth create", async () => {
    expect(ready).toBe(true)
    await cleanupByEmail(admin, E2E_CODES.compensationEmail, "student")

    const failing = createFailingSpecializedClient(admin)
    const result = await provisionAccount(
      {
        role: "student",
        email: E2E_CODES.compensationEmail,
        fullName: "E2E Compensation Student",
        studentNumber: E2E_CODES.compensationStudentNumber,
        temporaryPassword: password,
      },
      {
        loadSession: async () => adminPortalSession(),
        createAdminClient: () => failing,
      },
    )

    expect(result.ok).toBe(false)
    if (!result.ok) {
      expect(["specialized_failed", "incomplete"]).toContain(result.code)
      if (result.code === "specialized_failed") {
        expect(result.compensated).toBe(true)
      }
      if (result.userId) {
        created.push({ userId: result.userId, role: "student" })
      }
    }

    if (!result.ok && result.compensated && result.userId) {
      const { data, error } = await admin.auth.admin.getUserById(result.userId)
      expect(error || !data.user).toBeTruthy()
    }
  })

  it("allocates unique student numbers under concurrent RPC calls", async () => {
    expect(ready).toBe(true)
    const results = await Promise.all(
      Array.from({ length: 5 }, () =>
        admin.rpc("allocate_next_student_number"),
      ),
    )
    const numbers = results.map((r) => {
      expect(r.error).toBeNull()
      expect(typeof r.data).toBe("string")
      return String(r.data)
    })
    expect(new Set(numbers).size).toBe(numbers.length)
    for (const n of numbers) {
      expect(n).toMatch(/^PPC-\d{4}-\d{3,}$/)
    }
  })

  it("provisions a student without a client-supplied studentNumber", async () => {
    expect(ready).toBe(true)
    const email = "e2e-provision-auto-id@example.test"
    await cleanupByEmail(admin, email, "student")

    const result = await provisionStudent(
      {
        email,
        fullName: "E2E Auto Id Student",
        temporaryPassword: password,
        status: "active",
      },
      {
        loadSession: async () => adminPortalSession(),
        createAdminClient: () => admin,
      },
    )

    expect(result.ok).toBe(true)
    if (!result.ok) return
    created.push({ userId: result.userId, role: "student" })
    expect(result.studentNumber).toMatch(/^PPC-\d{4}-\d{3,}$/)
    await assertStudentGraph(admin, result.userId, result.studentNumber!)
  })

  it("keeps service-role and privileged modules out of browser component sources", () => {
    function collect(dir: string, acc: string[] = []): string[] {
      for (const name of readdirSync(dir)) {
        if (["node_modules", ".next", ".git"].includes(name)) continue
        const full = join(dir, name)
        if (statSync(full).isDirectory()) collect(full, acc)
        else if (/\.(ts|tsx)$/.test(name)) acc.push(full)
      }
      return acc
    }

    for (const file of collect(join(ROOT, "components"))) {
      const src = readFileSync(file, "utf8")
      expect(src, file).not.toMatch(/SUPABASE_SERVICE_ROLE_KEY/)
      expect(src, file).not.toMatch(/createPrivilegedClient/)
      expect(src, file).not.toMatch(/from ["']@\/lib\/supabase\/admin["']/)
      expect(src, file).not.toMatch(/from ["']@\/lib\/provisioning\/service["']/)
    }
  })
})
