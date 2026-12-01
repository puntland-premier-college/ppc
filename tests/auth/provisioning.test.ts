import { readFileSync, readdirSync, statSync } from "node:fs"
import { join } from "node:path"
import { describe, expect, it } from "vitest"

import type { PortalSession } from "@/lib/auth/access"
import { authorizeAdminCaller } from "@/lib/provisioning/authorize"
import {
  compensatePartialProvision,
  provisionAccount,
  provisionInstructor,
  provisionStudent,
} from "@/lib/provisioning/service"
import { validateProvisionInput } from "@/lib/provisioning/validate"
import {
  assertServerOnlyRuntime,
  PRIVILEGED_CLIENT_BROWSER_ERROR,
  readPrivilegedSupabaseEnv,
  sanitizeSecretEnvValue,
} from "@/lib/supabase/admin"

const ROOT = join(__dirname, "../..")

function session(roles: PortalSession["roles"], userId = "admin-user-id"): PortalSession {
  return {
    userId,
    email: "admin@example.com",
    roles,
    displayName: "Admin",
    initials: "A",
    mustChangePassword: false,
  }
}

type MockState = {
  numbersTaken: Set<string>
  createUserError?: { message: string }
  createUserId?: string
  insertErrors: Record<string, { code?: string; message: string } | null>
  deleteUserError?: { message: string }
  deletes: string[]
  inserts: { table: string; row: Record<string, unknown> }[]
  createUserCalls: number
  allocateSeq?: number
  rpcCalls?: string[]
}

function createMockAdmin(state: MockState) {
  if (!state.rpcCalls) state.rpcCalls = []
  const from = (table: string) => {
    const chain: Record<string, unknown> = {}
    const self = () => chain

    chain.select = () => self()
    chain.eq = (_col: string, value: unknown) => {
      chain.__eqValue = value
      return self()
    }
    chain.maybeSingle = async () => {
      const value = String(chain.__eqValue ?? "")
      if (state.numbersTaken.has(value)) {
        return { data: { user_id: "existing" }, error: null }
      }
      return { data: null, error: null }
    }
    chain.insert = async (row: Record<string, unknown> | Record<string, unknown>[]) => {
      const payload = Array.isArray(row) ? row[0] : row
      state.inserts.push({ table, row: payload })
      const err = state.insertErrors[table]
      if (err) return { data: null, error: err }
      return { data: payload, error: null }
    }
    chain.delete = () => {
      state.deletes.push(table)
      const delChain: Record<string, unknown> = {}
      delChain.eq = () => delChain
      return delChain
    }
    return chain
  }

  return {
    from,
    rpc: async (fn: string) => {
      state.rpcCalls!.push(fn)
      if (fn === "allocate_next_student_number") {
        state.allocateSeq = (state.allocateSeq ?? 98) + 1
        const n = String(state.allocateSeq).padStart(3, "0")
        return { data: `PPC-2026-${n}`, error: null }
      }
      if (fn === "allocate_next_instructor_number") {
        state.allocateSeq = (state.allocateSeq ?? 98) + 1
        const n = String(state.allocateSeq).padStart(3, "0")
        return { data: `INS-2026-${n}`, error: null }
      }
      return { data: null, error: { message: `unknown rpc ${fn}` } }
    },
    auth: {
      admin: {
        createUser: async () => {
          state.createUserCalls += 1
          if (state.createUserError) {
            return { data: { user: null }, error: state.createUserError }
          }
          return {
            data: { user: { id: state.createUserId ?? "new-user-id" } },
            error: null,
          }
        },
        deleteUser: async () => {
          if (state.deleteUserError) {
            return { data: null, error: state.deleteUserError }
          }
          state.deletes.push("auth.users")
          return { data: null, error: null }
        },
      },
    },
  }
}

const validStudent = {
  role: "student" as const,
  email: "student.new@example.com",
  fullName: "New Student",
  studentNumber: "PPC-2026-099",
  temporaryPassword: "TempPass1!",
}

const validInstructor = {
  role: "instructor" as const,
  email: "instructor.new@example.com",
  fullName: "New Instructor",
  instructorNumber: "INS-2026-099",
  temporaryPassword: "TempPass1!",
}

describe("validateProvisionInput", () => {
  it("accepts a valid student payload", () => {
    const result = validateProvisionInput(validStudent)
    expect(result.ok).toBe(true)
    if (result.ok) {
      expect(result.value.email).toBe("student.new@example.com")
      expect(result.value.studentNumber).toBe("PPC-2026-099")
    }
  })

  it("accepts a student payload without studentNumber (server will allocate)", () => {
    const { studentNumber: _ignored, ...withoutNumber } = validStudent
    const result = validateProvisionInput(withoutNumber)
    expect(result.ok).toBe(true)
    if (result.ok) {
      expect(result.value.studentNumber).toBeUndefined()
    }
  })

  it("rejects unsupported roles including admin", () => {
    const result = validateProvisionInput({
      ...validStudent,
      role: "admin",
    })
    expect(result.ok).toBe(false)
    if (!result.ok) {
      expect(result.issues[0]?.field).toBe("role")
    }
  })

  it("rejects invalid email and short password", () => {
    const result = validateProvisionInput({
      ...validStudent,
      email: "not-an-email",
      temporaryPassword: "short",
    })
    expect(result.ok).toBe(false)
    if (!result.ok) {
      expect(result.issues.some((i) => i.field === "email")).toBe(true)
      expect(result.issues.some((i) => i.field === "temporaryPassword")).toBe(
        true,
      )
    }
  })

  it("rejects malformed student numbers", () => {
    const result = validateProvisionInput({
      ...validStudent,
      studentNumber: "STU-1",
    })
    expect(result.ok).toBe(false)
  })
})

describe("authorizeAdminCaller", () => {
  it("allows a verified admin session", async () => {
    const result = await authorizeAdminCaller(async () => session(["admin"]))
    expect(result.ok).toBe(true)
    if (result.ok) expect(result.actor.userId).toBe("admin-user-id")
  })

  it("rejects anonymous callers", async () => {
    const result = await authorizeAdminCaller(async () => null)
    expect(result).toEqual({
      ok: false,
      code: "forbidden",
      message: "Authentication required.",
    })
  })

  it("rejects non-admin roles", async () => {
    const student = await authorizeAdminCaller(async () =>
      session(["student"]),
    )
    const instructor = await authorizeAdminCaller(async () =>
      session(["instructor"]),
    )
    expect(student.ok).toBe(false)
    expect(instructor.ok).toBe(false)
    if (!student.ok) expect(student.code).toBe("forbidden")
  })
})

describe("provisionAccount authorization and validation", () => {
  it("rejects non-admin before touching Auth or DB", async () => {
    const state: MockState = {
      numbersTaken: new Set(),
      insertErrors: {},
      deletes: [],
      inserts: [],
      createUserCalls: 0,
    }
    const result = await provisionAccount(validStudent, {
      loadSession: async () => session(["student"]),
      createAdminClient: () => createMockAdmin(state) as never,
    })
    expect(result.ok).toBe(false)
    if (!result.ok) {
      expect(result.code).toBe("forbidden")
      expect(result.stage).toBe("authorize")
    }
    expect(state.createUserCalls).toBe(0)
    expect(state.inserts).toHaveLength(0)
  })

  it("rejects unsupported roles without creating users", async () => {
    const state: MockState = {
      numbersTaken: new Set(),
      insertErrors: {},
      deletes: [],
      inserts: [],
      createUserCalls: 0,
    }
    const result = await provisionAccount(
      { ...validStudent, role: "admin" },
      {
        loadSession: async () => session(["admin"]),
        createAdminClient: () => createMockAdmin(state) as never,
      },
    )
    expect(result.ok).toBe(false)
    if (!result.ok) {
      expect(result.code).toBe("unsupported_role")
    }
    expect(state.createUserCalls).toBe(0)
  })

  it("returns invalid_input for bad payloads", async () => {
    const result = await provisionStudent(
      {
        email: "bad",
        fullName: "X",
        studentNumber: "nope",
        temporaryPassword: "x",
      },
      {
        loadSession: async () => session(["admin"]),
        createAdminClient: () => {
          throw new Error("should not create client for invalid input after auth")
        },
      },
    )
    // Validation runs after authorize; misconfigured client is only if validation passes.
    // For invalid input we still may create client only after validate — check service order.
    expect(result.ok).toBe(false)
    if (!result.ok) {
      expect(result.code).toBe("invalid_input")
    }
  })
})

describe("provisionAccount success and duplicates", () => {
  it("provisions a student through the full pipeline for an admin", async () => {
    const state: MockState = {
      numbersTaken: new Set(),
      insertErrors: {},
      deletes: [],
      inserts: [],
      createUserCalls: 0,
      createUserId: "stu-uuid",
    }
    const result = await provisionStudent(
      {
        email: validStudent.email,
        fullName: validStudent.fullName,
        studentNumber: validStudent.studentNumber,
        temporaryPassword: validStudent.temporaryPassword,
      },
      {
        loadSession: async () => session(["admin"]),
        createAdminClient: () => createMockAdmin(state) as never,
      },
    )
    expect(result).toEqual({
      ok: true,
      userId: "stu-uuid",
      role: "student",
      email: "student.new@example.com",
      studentNumber: "PPC-2026-099",
    })
    expect(state.createUserCalls).toBe(1)
    expect(state.rpcCalls).toEqual([])
    expect(state.inserts.map((i) => i.table)).toEqual([
      "profiles",
      "user_roles",
      "student_profiles",
    ])
    expect(state.inserts[1]?.row).toEqual({
      user_id: "stu-uuid",
      role: "student",
    })
  })

  it("allocates studentNumber when omitted", async () => {
    const state: MockState = {
      numbersTaken: new Set(),
      insertErrors: {},
      deletes: [],
      inserts: [],
      createUserCalls: 0,
      createUserId: "stu-auto",
      allocateSeq: 40,
    }
    const result = await provisionStudent(
      {
        email: "auto.id@example.com",
        fullName: "Auto Id Student",
        temporaryPassword: "TempPass1!",
      },
      {
        loadSession: async () => session(["admin"]),
        createAdminClient: () => createMockAdmin(state) as never,
      },
    )
    expect(result.ok).toBe(true)
    if (result.ok) {
      expect(result.studentNumber).toBe("PPC-2026-041")
    }
    expect(state.rpcCalls).toContain("allocate_next_student_number")
    const studentRow = state.inserts.find((i) => i.table === "student_profiles")
    expect(studentRow?.row.student_number).toBe("PPC-2026-041")
  })

  it("allocates instructorNumber when omitted", async () => {
    const state: MockState = {
      numbersTaken: new Set(),
      insertErrors: {},
      deletes: [],
      inserts: [],
      createUserCalls: 0,
      createUserId: "ins-auto",
      allocateSeq: 40,
    }
    const result = await provisionInstructor(
      {
        email: "auto.ins@example.com",
        fullName: "Auto Id Instructor",
        temporaryPassword: "TempPass1!",
      },
      {
        loadSession: async () => session(["admin"]),
        createAdminClient: () => createMockAdmin(state) as never,
      },
    )
    expect(result.ok).toBe(true)
    if (result.ok) {
      expect(result.instructorNumber).toBe("INS-2026-041")
    }
    expect(state.rpcCalls).toContain("allocate_next_instructor_number")
    const instructorRow = state.inserts.find((i) => i.table === "instructor_profiles")
    expect(instructorRow?.row.instructor_number).toBe("INS-2026-041")
  })

  it("accepts instructor payload without instructorNumber (server will allocate)", () => {
    const { instructorNumber: _ignored, ...withoutNumber } = validInstructor
    const result = validateProvisionInput(withoutNumber)
    expect(result.ok).toBe(true)
    if (result.ok) {
      expect(result.value.instructorNumber).toBeUndefined()
    }
  })

  it("provisions an instructor through the full pipeline for an admin", async () => {
    const state: MockState = {
      numbersTaken: new Set(),
      insertErrors: {},
      deletes: [],
      inserts: [],
      createUserCalls: 0,
      createUserId: "ins-uuid",
    }
    const result = await provisionInstructor(
      {
        email: validInstructor.email,
        fullName: validInstructor.fullName,
        instructorNumber: validInstructor.instructorNumber,
        temporaryPassword: validInstructor.temporaryPassword,
      },
      {
        loadSession: async () => session(["admin"]),
        createAdminClient: () => createMockAdmin(state) as never,
      },
    )
    expect(result.ok).toBe(true)
    if (result.ok) {
      expect(result.instructorNumber).toBe("INS-2026-099")
    }
    expect(state.rpcCalls).toEqual([])
    expect(state.inserts.map((i) => i.table)).toEqual([
      "profiles",
      "user_roles",
      "instructor_profiles",
    ])
  })

  it("rejects duplicate official numbers before Auth create", async () => {
    const state: MockState = {
      numbersTaken: new Set(["PPC-2026-099"]),
      insertErrors: {},
      deletes: [],
      inserts: [],
      createUserCalls: 0,
    }
    const result = await provisionAccount(validStudent, {
      loadSession: async () => session(["admin"]),
      createAdminClient: () => createMockAdmin(state) as never,
    })
    expect(result.ok).toBe(false)
    if (!result.ok) {
      expect(result.code).toBe("duplicate_number")
    }
    expect(state.createUserCalls).toBe(0)
  })

  it("maps duplicate email from Auth Admin without claiming success", async () => {
    const state: MockState = {
      numbersTaken: new Set(),
      insertErrors: {},
      deletes: [],
      inserts: [],
      createUserCalls: 0,
      createUserError: { message: "User already registered" },
    }
    const result = await provisionAccount(validStudent, {
      loadSession: async () => session(["admin"]),
      createAdminClient: () => createMockAdmin(state) as never,
    })
    expect(result.ok).toBe(false)
    if (!result.ok) {
      expect(result.code).toBe("duplicate_email")
      expect(result.stage).toBe("auth_user")
    }
  })
})

describe("partial failure compensation", () => {
  it("compensates when specialized profile insert fails", async () => {
    const state: MockState = {
      numbersTaken: new Set(),
      insertErrors: {
        student_profiles: { code: "23505", message: "duplicate key" },
      },
      deletes: [],
      inserts: [],
      createUserCalls: 0,
      createUserId: "partial-user",
    }
    const result = await provisionAccount(validStudent, {
      loadSession: async () => session(["admin"]),
      createAdminClient: () => createMockAdmin(state) as never,
    })
    expect(result.ok).toBe(false)
    if (!result.ok) {
      expect(result.code).toBe("duplicate_number")
      expect(result.compensated).toBe(true)
      expect(result.userId).toBe("partial-user")
    }
    expect(state.deletes).toContain("auth.users")
    expect(state.deletes).toContain("profiles")
    expect(state.deletes).toContain("user_roles")
    expect(state.deletes).toContain("student_profiles")
  })

  it("reports incomplete when Auth delete compensation fails", async () => {
    const state: MockState = {
      numbersTaken: new Set(),
      insertErrors: {
        profiles: { message: "insert failed" },
      },
      deletes: [],
      inserts: [],
      createUserCalls: 0,
      createUserId: "orphan-user",
      deleteUserError: { message: "delete failed" },
    }
    const result = await provisionAccount(validStudent, {
      loadSession: async () => session(["admin"]),
      createAdminClient: () => createMockAdmin(state) as never,
    })
    expect(result.ok).toBe(false)
    if (!result.ok) {
      expect(result.code).toBe("incomplete")
      expect(result.compensated).toBe(false)
      expect(result.userId).toBe("orphan-user")
      expect(result.message).toMatch(/Operator recovery required/)
    }
  })

  it("compensatePartialProvision returns compensated false on deleteUser error", async () => {
    const state: MockState = {
      numbersTaken: new Set(),
      insertErrors: {},
      deletes: [],
      inserts: [],
      createUserCalls: 0,
      deleteUserError: { message: "nope" },
    }
    const result = await compensatePartialProvision(
      createMockAdmin(state) as never,
      "u1",
      "instructor",
    )
    expect(result.compensated).toBe(false)
  })
})

describe("privileged client env and browser guard", () => {
  it("sanitizes quoted secrets without exposing them", () => {
    expect(sanitizeSecretEnvValue('  "abc.def.ghi"  ')).toBe("abc.def.ghi")
  })

  it("readPrivilegedSupabaseEnv fails closed without the service-role key", () => {
    const result = readPrivilegedSupabaseEnv({
      PPC_SUPABASE_ENV: "local",
      LOCAL_SUPABASE_URL: "http://127.0.0.1:54321",
      LOCAL_SUPABASE_PUBLISHABLE_KEY: "publishable",
    })
    expect(result.ok).toBe(false)
    if (!result.ok) {
      // Operator message may name the env var; it must not leak a key value.
      expect(result.message).not.toMatch(/eyJ[A-Za-z0-9_-]+\./)
      expect(result.message).not.toMatch(/sb_secret_/i)
      expect(JSON.stringify(result)).not.toMatch(/eyJ[A-Za-z0-9_-]+\./)
    }
  })

  it("rejects service-role key equal to publishable key", () => {
    // Minimal 3-segment JWT with role service_role in payload
    const header = Buffer.from(
      JSON.stringify({ alg: "HS256", typ: "JWT" }),
    ).toString("base64url")
    const payload = Buffer.from(
      JSON.stringify({ role: "service_role" }),
    ).toString("base64url")
    const fakeJwt = `${header}.${payload}.sig`

    const result = readPrivilegedSupabaseEnv({
      PPC_SUPABASE_ENV: "local",
      LOCAL_SUPABASE_URL: "http://127.0.0.1:54321",
      LOCAL_SUPABASE_PUBLISHABLE_KEY: fakeJwt,
      LOCAL_SUPABASE_SERVICE_ROLE_KEY: fakeJwt,
    })
    expect(result.ok).toBe(false)
  })

  it("assertServerOnlyRuntime does not throw in node", () => {
    expect(() => assertServerOnlyRuntime()).not.toThrow()
    expect(PRIVILEGED_CLIENT_BROWSER_ERROR).toMatch(/server-only/i)
  })
})

describe("service-role secret must not appear in client bundles / browser sources", () => {
  function collectFiles(dir: string, acc: string[] = []): string[] {
    for (const name of readdirSync(dir)) {
      if (
        name === "node_modules" ||
        name === ".next" ||
        name === ".git" ||
        name === "dist"
      ) {
        continue
      }
      const full = join(dir, name)
      const st = statSync(full)
      if (st.isDirectory()) collectFiles(full, acc)
      else if (/\.(ts|tsx|js|jsx|mjs|cjs)$/.test(name)) acc.push(full)
    }
    return acc
  }

  it("client entry and components do not import privileged admin or set SERVICE_ROLE", () => {
    const clientPath = join(ROOT, "lib/supabase/client.ts")
    const clientSrc = readFileSync(clientPath, "utf8")
    expect(clientSrc).not.toMatch(/SERVICE_ROLE/)
    expect(clientSrc).not.toMatch(/createPrivilegedClient|lib\/supabase\/admin/)
    expect(clientSrc).not.toMatch(/lib\/provisioning/)

    const allowedProvisioning = [
      "@/lib/provisioning/actions",
      "@/lib/provisioning/action-result",
    ]
    const componentFiles = collectFiles(join(ROOT, "components"))
    for (const file of componentFiles) {
      const src = readFileSync(file, "utf8")
      expect(src, file).not.toMatch(/SUPABASE_SERVICE_ROLE_KEY/)
      expect(src, file).not.toMatch(/createPrivilegedClient/)
      expect(src, file).not.toMatch(/from ["']@\/lib\/supabase\/admin["']/)
      expect(src, file).not.toMatch(/from ["']@\/lib\/provisioning\/(service|admin-actions|admin)["']/)
      expect(src, file).not.toMatch(/from ["']@\/lib\/provisioning["']/)
      const imports = src.match(/from ["']@\/lib\/provisioning\/[^"']+["']/g) ?? []
      for (const imp of imports) {
        expect(
          allowedProvisioning.some((a) => imp.includes(a)),
          `${file}: unexpected import ${imp}`,
        ).toBe(true)
      }
    }
  })

  it(".env.example documents dual targets and non-public service role", () => {
    const example = readFileSync(join(ROOT, ".env.example"), "utf8")
    expect(example).toMatch(/PPC_SUPABASE_ENV/)
    expect(example).toMatch(/LOCAL_SUPABASE_SERVICE_ROLE_KEY/)
    expect(example).toMatch(/CLOUD_SUPABASE_SERVICE_ROLE_KEY/)
    expect(example).toMatch(/Never prefix with NEXT_PUBLIC_/i)
    expect(example).not.toMatch(/^NEXT_PUBLIC_.*SERVICE_ROLE/m)
  })
})
