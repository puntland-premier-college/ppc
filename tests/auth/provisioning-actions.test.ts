import { readFileSync, readdirSync, statSync } from "node:fs"
import { join } from "node:path"
import { describe, expect, it } from "vitest"

import type { PortalSession } from "@/lib/auth/access"
import {
  areProvisioningWritesEnabled,
  getProvisioningWriteGate,
  mapAccountStatus,
  parseCityCountry,
  runCreateInstructorAccount,
  runCreateStudentAccount,
  toSafeActionResult,
} from "@/lib/provisioning/admin-actions"
import { STUDENT_GENDER_OPTIONS } from "@/lib/admin/student-gender"
import {
  provisionErrorNotice,
  provisionSuccessNotice,
} from "@/lib/provisioning/action-result"
import type { ProvisionResult } from "@/lib/provisioning/types"

const ROOT = join(__dirname, "../..")

function session(
  roles: PortalSession["roles"],
  userId = "admin-user-id",
): PortalSession {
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
  allocateError?: { message: string }
  rpcCalls: string[]
}

function createMockAdmin(state: MockState) {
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
    chain.insert = async (
      row: Record<string, unknown> | Record<string, unknown>[],
    ) => {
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
      state.rpcCalls.push(fn)
      if (fn === "allocate_next_student_number") {
        if (state.allocateError) {
          return { data: null, error: state.allocateError }
        }
        state.allocateSeq = (state.allocateSeq ?? 87) + 1
        const n = String(state.allocateSeq).padStart(3, "0")
        return { data: `PPC-2026-${n}`, error: null }
      }
      if (fn === "allocate_next_instructor_number") {
        if (state.allocateError) {
          return { data: null, error: state.allocateError }
        }
        state.allocateSeq = (state.allocateSeq ?? 87) + 1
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

function emptyMockState(overrides: Partial<MockState> = {}): MockState {
  return {
    numbersTaken: new Set(),
    insertErrors: {},
    deletes: [],
    inserts: [],
    createUserCalls: 0,
    rpcCalls: [],
    ...overrides,
  }
}

function studentForm(overrides: Record<string, string> = {}): FormData {
  const fd = new FormData()
  const base: Record<string, string> = {
    firstName: "Amina",
    lastName: "Hassan",
    email: "amina.new@example.com",
    phone: "+252600000001",
    dateOfBirth: "2002-04-14",
    cityCountry: "Garowe, Somalia",
    temporaryPassword: "TempPass88!",
    accountStatus: "Active",
    gender: "Female",
    ...overrides,
  }
  for (const [key, value] of Object.entries(base)) {
    fd.set(key, value)
  }
  return fd
}

function instructorForm(overrides: Record<string, string> = {}): FormData {
  const fd = new FormData()
  const base: Record<string, string> = {
    firstName: "Omar",
    lastName: "Ali",
    email: "omar.new@example.com",
    phone: "+252600000002",
    cityCountry: "Bosaso, Somalia",
    temporaryPassword: "TempPass88!",
    specialization: "Computer Science",
    bio: "Educator",
    accountStatus: "Active",
    ...overrides,
  }
  for (const [key, value] of Object.entries(base)) {
    fd.set(key, value)
  }
  return fd
}

describe("provisioning write gate and helpers", () => {
  it("keeps writes disabled unless PPC_ALLOW_ACCOUNT_PROVISIONING=server", () => {
    expect(areProvisioningWritesEnabled({})).toBe(false)
    expect(areProvisioningWritesEnabled({ PPC_ALLOW_ACCOUNT_PROVISIONING: "yes" })).toBe(
      false,
    )
    expect(
      areProvisioningWritesEnabled({ PPC_ALLOW_ACCOUNT_PROVISIONING: "server" }),
    ).toBe(true)
  })

  it("allows Cloud provisioning when opt-in and service-role credentials are valid", () => {
    const gate = getProvisioningWriteGate({
      PPC_ALLOW_ACCOUNT_PROVISIONING: "server",
      PPC_SUPABASE_ENV: "cloud",
      CLOUD_SUPABASE_URL: "https://abcdefghijabcdefghij.supabase.co",
      CLOUD_SUPABASE_PUBLISHABLE_KEY: "pub",
      CLOUD_SUPABASE_SERVICE_ROLE_KEY:
        "eyJhbGciOiJIUzI1NiJ9.eyJyb2xlIjoic2VydmljZV9yb2xlIn0.sig",
    })
    expect(gate.ok).toBe(true)
  })

  it("still refuses provisioning when the opt-in flag is unset on Cloud", () => {
    const gate = getProvisioningWriteGate({
      PPC_SUPABASE_ENV: "cloud",
      CLOUD_SUPABASE_URL: "https://abcdefghijabcdefghij.supabase.co",
      CLOUD_SUPABASE_PUBLISHABLE_KEY: "pub",
      CLOUD_SUPABASE_SERVICE_ROLE_KEY:
        "eyJhbGciOiJIUzI1NiJ9.eyJyb2xlIjoic2VydmljZV9yb2xlIn0.sig",
    })
    expect(gate.ok).toBe(false)
    if (!gate.ok) expect(gate.message).toMatch(/PPC_ALLOW_ACCOUNT_PROVISIONING/i)
  })

  it("gender options are exactly Male and Female", () => {
    expect([...STUDENT_GENDER_OPTIONS]).toEqual(["Male", "Female"])
  })

  it("maps account status and city/country for form payloads", () => {
    expect(mapAccountStatus("Active")).toBe("active")
    expect(mapAccountStatus("Pending")).toBe("inactive")
    expect(mapAccountStatus("Suspended")).toBe("suspended")
    expect(parseCityCountry("Garowe, Somalia")).toEqual({
      city: "Garowe",
      country: "Somalia",
    })
    expect(parseCityCountry("Garowe")).toEqual({ city: "Garowe" })
  })

  it("maps safe UI notices from action results", () => {
    expect(
      provisionSuccessNotice({
        ok: true,
        role: "student",
        email: "a@example.com",
        userId: "u1",
        message: "Student account created for a@example.com.",
      }),
    ).toContain("a@example.com")
    expect(
      provisionErrorNotice({
        ok: false,
        code: "duplicate_email",
        message: "Email already registered.",
      }),
    ).toBe("Email already registered.")
  })

  it("toSafeActionResult never includes passwords", () => {
    const failure = toSafeActionResult(
      {
        ok: false,
        stage: "validate",
        code: "invalid_input",
        message: "A valid email is required.",
      },
      "student",
    )
    expect(JSON.stringify(failure)).not.toMatch(/TempPass|password/i)

    const success = toSafeActionResult(
      {
        ok: true,
        userId: "u1",
        role: "instructor",
        email: "i@example.com",
      } satisfies ProvisionResult,
      "instructor",
    )
    expect(success.ok).toBe(true)
  })
})

describe("runCreateStudentAccount", () => {
  it("refuses writes when the opt-in flag is unset (no Auth calls)", async () => {
    const state = emptyMockState()
    const result = await runCreateStudentAccount(studentForm(), {
      writesEnabled: false,
      loadSession: async () => session(["admin"]),
      createAdminClient: () => createMockAdmin(state) as never,
    })
    expect(result.ok).toBe(false)
    if (!result.ok) expect(result.code).toBe("misconfigured")
    expect(state.createUserCalls).toBe(0)
  })

  it("allows Cloud target when opt-in and credentials resolve (uses injected admin client)", async () => {
    const state = emptyMockState({ createUserId: "cloud-stu-1", allocateSeq: 10 })
    const result = await runCreateStudentAccount(studentForm(), {
      env: {
        PPC_ALLOW_ACCOUNT_PROVISIONING: "server",
        PPC_SUPABASE_ENV: "cloud",
        CLOUD_SUPABASE_URL: "https://abcdefghijabcdefghij.supabase.co",
        CLOUD_SUPABASE_PUBLISHABLE_KEY: "pub",
        CLOUD_SUPABASE_SERVICE_ROLE_KEY:
          "eyJhbGciOiJIUzI1NiJ9.eyJyb2xlIjoic2VydmljZV9yb2xlIn0.sig",
      },
      loadSession: async () => session(["admin"]),
      createAdminClient: () => createMockAdmin(state) as never,
    })
    expect(result.ok).toBe(true)
    if (result.ok) {
      expect(result.studentNumber).toBe("PPC-2026-011")
    }
    expect(state.createUserCalls).toBe(1)
  })

  it("rejects anonymous and non-admin before privileged work", async () => {
    const state = emptyMockState()
    const anon = await runCreateStudentAccount(studentForm(), {
      writesEnabled: true,
      loadSession: async () => null,
      createAdminClient: () => createMockAdmin(state) as never,
    })
    const student = await runCreateStudentAccount(studentForm(), {
      writesEnabled: true,
      loadSession: async () => session(["student"]),
      createAdminClient: () => createMockAdmin(state) as never,
    })
    expect(anon.ok).toBe(false)
    expect(student.ok).toBe(false)
    if (!anon.ok) expect(anon.code).toBe("forbidden")
    if (!student.ok) expect(student.code).toBe("forbidden")
    expect(state.createUserCalls).toBe(0)
  })

  it("rejects invalid input and does not create Auth users", async () => {
    const state = emptyMockState()
    const result = await runCreateStudentAccount(
      studentForm({ email: "bad", temporaryPassword: "x" }),
      {
        writesEnabled: true,
        loadSession: async () => session(["admin"]),
        createAdminClient: () => createMockAdmin(state) as never,
      },
    )
    expect(result.ok).toBe(false)
    if (!result.ok) expect(result.code).toBe("invalid_input")
    expect(state.createUserCalls).toBe(0)
    expect(JSON.stringify(result)).not.toContain("TempPass")
  })

  it("provisions a student with server-allocated Student ID", async () => {
    const state = emptyMockState({ createUserId: "stu-action-1", allocateSeq: 87 })
    const password = "TempPass88!"
    const result = await runCreateStudentAccount(
      studentForm({
        temporaryPassword: password,
        studentNumber: "PPC-2099-001",
      }),
      {
        writesEnabled: true,
        loadSession: async () => session(["admin"]),
        createAdminClient: () => createMockAdmin(state) as never,
      },
    )
    expect(result).toMatchObject({
      ok: true,
      role: "student",
      email: "amina.new@example.com",
      userId: "stu-action-1",
      studentNumber: "PPC-2026-088",
    })
    expect(state.rpcCalls).toContain("allocate_next_student_number")
    expect(JSON.stringify(result)).not.toContain(password)
    expect(JSON.stringify(result)).not.toContain("PPC-2099-001")
    expect(state.inserts.map((i) => i.table)).toEqual([
      "profiles",
      "user_roles",
      "student_profiles",
    ])
    const studentRow = state.inserts.find((i) => i.table === "student_profiles")
    expect(studentRow?.row.student_number).toBe("PPC-2026-088")
  })

  it("ignores cosmetic program/year/enrollment FormData and never writes enrollments", async () => {
    const state = emptyMockState({ createUserId: "stu-no-enroll", allocateSeq: 40 })
    const result = await runCreateStudentAccount(
      studentForm({
        programDisplay: "Bachelor of Computer Science",
        academicYearDisplay: "2026",
        enrollmentDisplay: "Enrolled",
        admissionDate: "2026-09-01",
      }),
      {
        writesEnabled: true,
        loadSession: async () => session(["admin"]),
        createAdminClient: () => createMockAdmin(state) as never,
      },
    )
    expect(result.ok).toBe(true)
    expect(state.inserts.map((i) => i.table)).toEqual([
      "profiles",
      "user_roles",
      "student_profiles",
    ])
    expect(state.inserts.map((i) => i.table)).not.toContain("enrollments")
    expect(state.inserts.map((i) => i.table)).not.toContain("course_enrollments")
    const serialized = JSON.stringify(state.inserts)
    expect(serialized).not.toMatch(/Bachelor of Computer Science|programDisplay|enrollmentDisplay/)
    const studentRow = state.inserts.find((i) => i.table === "student_profiles")
    expect(studentRow?.row.admission_date).toBe("2026-09-01")
    expect(studentRow?.row).not.toHaveProperty("program_id")
    expect(studentRow?.row.status).toBe("active")
  })

  it("surfaces duplicate email and duplicate allocated student number", async () => {
    const dupNumber = emptyMockState({
      numbersTaken: new Set(["PPC-2026-088"]),
      allocateSeq: 87,
    })
    const numberResult = await runCreateStudentAccount(studentForm(), {
      writesEnabled: true,
      loadSession: async () => session(["admin"]),
      createAdminClient: () => createMockAdmin(dupNumber) as never,
    })
    expect(numberResult.ok).toBe(false)
    if (!numberResult.ok) expect(numberResult.code).toBe("duplicate_number")

    const dupEmail = emptyMockState({
      createUserError: { message: "User already registered" },
    })
    const emailResult = await runCreateStudentAccount(studentForm(), {
      writesEnabled: true,
      loadSession: async () => session(["admin"]),
      createAdminClient: () => createMockAdmin(dupEmail) as never,
    })
    expect(emailResult.ok).toBe(false)
    if (!emailResult.ok) expect(emailResult.code).toBe("duplicate_email")
  })

  it("surfaces incomplete when compensation fails after partial provision", async () => {
    const state = emptyMockState({
      insertErrors: { profiles: { message: "insert failed" } },
      createUserId: "orphan-stu",
      deleteUserError: { message: "delete failed" },
    })
    const result = await runCreateStudentAccount(studentForm(), {
      writesEnabled: true,
      loadSession: async () => session(["admin"]),
      createAdminClient: () => createMockAdmin(state) as never,
    })
    expect(result.ok).toBe(false)
    if (!result.ok) {
      expect(result.code).toBe("incomplete")
      expect(result.compensated).toBe(false)
      expect(result.message).toMatch(/Operator recovery required/)
    }
  })
})

describe("runCreateInstructorAccount", () => {
  it("rejects non-admin and invalid create input", async () => {
    const state = emptyMockState()
    const forbidden = await runCreateInstructorAccount(instructorForm(), {
      writesEnabled: true,
      loadSession: async () => session(["instructor"]),
      createAdminClient: () => createMockAdmin(state) as never,
    })
    expect(forbidden.ok).toBe(false)
    if (!forbidden.ok) expect(forbidden.code).toBe("forbidden")

    const invalid = await runCreateInstructorAccount(
      instructorForm({ email: "bad", temporaryPassword: "x" }),
      {
        writesEnabled: true,
        loadSession: async () => session(["admin"]),
        createAdminClient: () => createMockAdmin(state) as never,
      },
    )
    expect(invalid.ok).toBe(false)
    if (!invalid.ok) expect(invalid.code).toBe("invalid_input")
    expect(state.createUserCalls).toBe(0)
  })

  it("provisions an instructor with server-allocated Instructor ID", async () => {
    const state = emptyMockState({ createUserId: "ins-action-1", allocateSeq: 87 })
    const result = await runCreateInstructorAccount(
      instructorForm({ instructorNumber: "INS-2099-001" }),
      {
        writesEnabled: true,
        loadSession: async () => session(["admin"]),
        createAdminClient: () => createMockAdmin(state) as never,
      },
    )
    expect(result.ok).toBe(true)
    if (result.ok) {
      expect(result.role).toBe("instructor")
      expect(result.message).toContain("omar.new@example.com")
      expect(result.instructorNumber).toBe("INS-2026-088")
    }
    expect(state.rpcCalls).toContain("allocate_next_instructor_number")
    expect(JSON.stringify(result)).not.toContain("INS-2099-001")
    expect(state.inserts.map((i) => i.table)).toEqual([
      "profiles",
      "user_roles",
      "instructor_profiles",
    ])
    const instructorRow = state.inserts.find((i) => i.table === "instructor_profiles")
    expect(instructorRow?.row.instructor_number).toBe("INS-2026-088")
  })

  it("compensates on specialized profile failure without reporting success", async () => {
    const state = emptyMockState({
      insertErrors: {
        instructor_profiles: { code: "23505", message: "duplicate key" },
      },
      createUserId: "partial-ins",
    })
    const result = await runCreateInstructorAccount(instructorForm(), {
      writesEnabled: true,
      loadSession: async () => session(["admin"]),
      createAdminClient: () => createMockAdmin(state) as never,
    })
    expect(result.ok).toBe(false)
    if (!result.ok) {
      expect(result.code).toBe("duplicate_number")
      expect(result.compensated).toBe(true)
    }
    expect(state.deletes).toContain("auth.users")
  })
})

describe("admin UI wiring and client bundle hygiene", () => {
  function collectFiles(dir: string, acc: string[] = []): string[] {
    for (const name of readdirSync(dir)) {
      if (["node_modules", ".next", ".git", "dist"].includes(name)) continue
      const full = join(dir, name)
      const st = statSync(full)
      if (st.isDirectory()) collectFiles(full, acc)
      else if (/\.(ts|tsx|js|jsx)$/.test(name)) acc.push(full)
    }
    return acc
  }

  it("Add Student / Add Instructor forms call Server Actions and require temporary password", () => {
    const studentSrc = readFileSync(
      join(ROOT, "components/admin/students/student-form-modal.tsx"),
      "utf8",
    )
    const instructorSrc = readFileSync(
      join(ROOT, "components/admin/instructors/instructor-form-modal.tsx"),
      "utf8",
    )
    expect(studentSrc).toMatch(/createStudentAccount/)
    expect(instructorSrc).toMatch(/createInstructorAccount/)
    expect(studentSrc).toMatch(/temporaryPassword/)
    expect(instructorSrc).toMatch(/temporaryPassword/)
    expect(studentSrc).toMatch(/tone="error"/)
    expect(instructorSrc).toMatch(/tone="error"/)
    expect(studentSrc).toMatch(/Creating account/)
    expect(instructorSrc).toMatch(/Creating account/)
    expect(studentSrc).toMatch(/Assigned automatically/)
    expect(studentSrc).toMatch(/STUDENT_GENDER_OPTIONS/)
    expect(studentSrc).not.toMatch(/Prefer not to say/)
    expect(studentSrc).not.toMatch(/name=["']studentNumber["'][^>]*required/)
    expect(studentSrc).toMatch(/router\.refresh/)
    expect(studentSrc).toMatch(/name=["']admissionDate["']/)
    // Enrollment happens in the registration wizard now (the Enrollments page was removed).
    expect(studentSrc).toMatch(/\/admin\/students\/new/)
    expect(studentSrc).not.toMatch(/\/admin\/enrollments/)
    expect(studentSrc).not.toMatch(/programDisplay|academicYearDisplay|enrollmentDisplay/)
    expect(studentSrc).not.toMatch(/from ['"]@\/data\/programs['"]/)
    expect(instructorSrc).toMatch(/Assigned automatically/)
    expect(instructorSrc).not.toMatch(/name=["']instructorNumber["'][^>]*required/)
    expect(instructorSrc).toMatch(/router\.refresh/)
    expect(studentSrc).not.toMatch(/lib\/supabase\/admin|createPrivilegedClient|SERVICE_ROLE/)
    expect(instructorSrc).not.toMatch(/lib\/supabase\/admin|createPrivilegedClient|SERVICE_ROLE/)
    expect(studentSrc).not.toMatch(/from ['"]@\/lib\/provisioning\/service['"]/)
    expect(instructorSrc).not.toMatch(/from ['"]@\/lib\/provisioning\/service['"]/)
  })

  it("list pages only show success from Server Action result messages", () => {
    const studentsList = readFileSync(
      join(ROOT, "components/admin/students/students-list.tsx"),
      "utf8",
    )
    const instructorsList = readFileSync(
      join(ROOT, "components/admin/instructors/instructors-list.tsx"),
      "utf8",
    )
    expect(studentsList).toMatch(/save\.result\.message/)
    expect(studentsList).not.toMatch(/Refresh the page/)
    expect(studentsList).not.toMatch(/edit-mock/)
    expect(studentsList).not.toMatch(/Student added successfully\./)
    expect(instructorsList).toMatch(/save\.result\.message/)
    expect(instructorsList).not.toMatch(/Refresh the page/)
    expect(instructorsList).not.toMatch(/edit-mock/)
    expect(instructorsList).not.toMatch(/Instructor added successfully\./)
  })

  it("client components never import privileged provisioning modules", () => {
    const allowed = [
      "@/lib/provisioning/actions",
      "@/lib/provisioning/action-result",
    ]
    for (const file of collectFiles(join(ROOT, "components"))) {
      const src = readFileSync(file, "utf8")
      expect(src, file).not.toMatch(/SUPABASE_SERVICE_ROLE_KEY/)
      expect(src, file).not.toMatch(/createPrivilegedClient/)
      expect(src, file).not.toMatch(/from ["']@\/lib\/supabase\/admin["']/)
      expect(src, file).not.toMatch(/from ["']@\/lib\/provisioning\/service["']/)
      expect(src, file).not.toMatch(/from ["']@\/lib\/provisioning\/admin-actions["']/)
      expect(src, file).not.toMatch(/from ["']@\/lib\/provisioning["']/)
      const imports = src.match(/from ["']@\/lib\/provisioning\/[^"']+["']/g) ?? []
      for (const imp of imports) {
        const ok = allowed.some((a) => imp.includes(a.replace("@/", "")))
        expect(ok, `${file}: ${imp}`).toBe(true)
      }
    }
  })

  it(".env.example documents write gate and non-public service role", () => {
    const example = readFileSync(join(ROOT, ".env.example"), "utf8")
    expect(example).toMatch(/PPC_ALLOW_ACCOUNT_PROVISIONING/)
    expect(example).toMatch(/LOCAL_SUPABASE_SERVICE_ROLE_KEY/)
    expect(example).not.toMatch(/^NEXT_PUBLIC_.*SERVICE_ROLE/m)
  })
})

describe("gender is male or female only", () => {
  it("accepts only male and female everywhere", async () => {
    const { toDbGender } = await import("@/lib/admin/student-gender")
    const { GENDER_VALUES } = await import("@/lib/admin/student-registration/types")
    expect([...GENDER_VALUES]).toEqual(["male", "female"])
    expect(toDbGender("Male")).toBe("male")
    expect(toDbGender("female")).toBe("female")
    expect(toDbGender("other")).toBeNull()
    expect(toDbGender("Prefer not to say")).toBeNull()
  })
})
