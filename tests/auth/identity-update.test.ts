import { readFileSync } from "node:fs"
import { join } from "node:path"
import { describe, expect, it } from "vitest"

import type { PortalSession } from "@/lib/auth/access"
import {
  INSTRUCTOR_IDENTITY_RPC,
  runUpdateInstructorIdentity,
  runUpdateStudentIdentity,
  STUDENT_IDENTITY_RPC,
} from "@/lib/admin/identity-update"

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
  rpcResult?: string | null
  rpcError?: { message: string } | null
  rpcCalls: { name: string; args: Record<string, unknown> }[]
}

function createMockSessionClient(state: MockState) {
  return {
    rpc: async (name: string, args: Record<string, unknown>) => {
      state.rpcCalls.push({ name, args })
      if (state.rpcError) return { data: null, error: state.rpcError }
      return { data: state.rpcResult ?? null, error: null }
    },
  }
}

function studentForm(overrides: Record<string, string> = {}): FormData {
  const fd = new FormData()
  const values = {
    studentNumber: "PPC-2099-812",
    firstName: "Ada",
    lastName: "Lovelace",
    phone: "25261",
    cityCountry: "Garowe, Somalia",
    dateOfBirth: "2001-05-10",
    accountStatus: "Active",
    email: "should-not-write@example.test",
    ...overrides,
  }
  for (const [key, value] of Object.entries(values)) {
    fd.set(key, value)
  }
  return fd
}

function instructorForm(overrides: Record<string, string> = {}): FormData {
  const fd = new FormData()
  const values = {
    instructorNumber: "INS-2099-812",
    firstName: "Grace",
    lastName: "Hopper",
    phone: "25262",
    cityCountry: "Bosaso, Somalia",
    dateOfBirth: "1988-03-14",
    accountStatus: "Active",
    specialization: "Compilers",
    bio: "Builds practical courses.",
    email: "should-not-write@example.test",
    ...overrides,
  }
  for (const [key, value] of Object.entries(values)) {
    fd.set(key, value)
  }
  return fd
}

describe("admin identity updates", () => {
  it("rejects unauthenticated callers", async () => {
    const result = await runUpdateStudentIdentity(studentForm(), {
      loadSession: async () => null,
      createSessionClient: async () =>
        createMockSessionClient({ rpcCalls: [] }) as never,
    })
    expect(result.ok).toBe(false)
    if (!result.ok) expect(result.code).toBe("forbidden")
  })

  it("rejects non-admin callers", async () => {
    const student = await runUpdateStudentIdentity(studentForm(), {
      loadSession: async () => session(["student"]),
      createSessionClient: async () =>
        createMockSessionClient({ rpcCalls: [] }) as never,
    })
    const instructor = await runUpdateInstructorIdentity(instructorForm(), {
      loadSession: async () => session(["instructor"]),
      createSessionClient: async () =>
        createMockSessionClient({ rpcCalls: [] }) as never,
    })
    expect(student.ok).toBe(false)
    expect(instructor.ok).toBe(false)
    if (!student.ok) expect(student.code).toBe("forbidden")
    if (!instructor.ok) expect(instructor.code).toBe("forbidden")
  })

  it("rejects invalid status and malformed dates", async () => {
    const badStatus = await runUpdateStudentIdentity(
      studentForm({ accountStatus: "NotAStatus" }),
      {
        loadSession: async () => session(["admin"]),
        createSessionClient: async () =>
          createMockSessionClient({ rpcCalls: [] }) as never,
      },
    )
    const badDate = await runUpdateStudentIdentity(
      studentForm({ dateOfBirth: "13-40-2020" }),
      {
        loadSession: async () => session(["admin"]),
        createSessionClient: async () =>
          createMockSessionClient({ rpcCalls: [] }) as never,
      },
    )
    expect(badStatus.ok).toBe(false)
    expect(badDate.ok).toBe(false)
    if (!badStatus.ok) expect(badStatus.code).toBe("validation")
    if (!badDate.ok) expect(badDate.code).toBe("validation")
  })

  it("returns not_found when the atomic RPC returns null", async () => {
    const result = await runUpdateStudentIdentity(studentForm(), {
      loadSession: async () => session(["admin"]),
      createSessionClient: async () =>
        createMockSessionClient({ rpcCalls: [], rpcResult: null }) as never,
    })
    expect(result.ok).toBe(false)
    if (!result.ok) expect(result.code).toBe("not_found")
  })

  it("returns db_error when the atomic RPC fails (no false success)", async () => {
    const state: MockState = {
      rpcCalls: [],
      rpcError: { message: "extension failed" },
    }
    const result = await runUpdateStudentIdentity(studentForm(), {
      loadSession: async () => session(["admin"]),
      createSessionClient: async () => createMockSessionClient(state) as never,
    })
    expect(result.ok).toBe(false)
    if (!result.ok) expect(result.code).toBe("db_error")
    expect(state.rpcCalls).toHaveLength(1)
    expect(state.rpcCalls[0].name).toBe(STUDENT_IDENTITY_RPC)
  })

  it("admin student update uses a single atomic RPC with allowlisted args", async () => {
    const state: MockState = {
      rpcCalls: [],
      rpcResult: "PPC-2099-812",
    }
    const result = await runUpdateStudentIdentity(studentForm(), {
      loadSession: async () => session(["admin"]),
      createSessionClient: async () => createMockSessionClient(state) as never,
    })
    expect(result.ok).toBe(true)
    expect(state.rpcCalls).toHaveLength(1)
    expect(state.rpcCalls[0].name).toBe(STUDENT_IDENTITY_RPC)
    expect(state.rpcCalls[0].args).toMatchObject({
      p_student_number: "PPC-2099-812",
      p_full_name: "Ada Lovelace",
      p_phone: "25261",
      p_city: "Garowe",
      p_country: "Somalia",
      p_date_of_birth: "2001-05-10",
      p_status: "active",
    })
    expect(state.rpcCalls[0].args).not.toHaveProperty("email")
    expect(state.rpcCalls[0].args).not.toHaveProperty("p_email")
  })

  it("admin instructor update uses a single atomic RPC with allowlisted args", async () => {
    const state: MockState = {
      rpcCalls: [],
      rpcResult: "INS-2099-812",
    }
    const result = await runUpdateInstructorIdentity(instructorForm(), {
      loadSession: async () => session(["admin"]),
      createSessionClient: async () => createMockSessionClient(state) as never,
    })
    expect(result.ok).toBe(true)
    expect(state.rpcCalls).toHaveLength(1)
    expect(state.rpcCalls[0].name).toBe(INSTRUCTOR_IDENTITY_RPC)
    expect(state.rpcCalls[0].args).toMatchObject({
      p_instructor_number: "INS-2099-812",
      p_specialization: "Compilers",
      p_bio: "Builds practical courses.",
      p_status: "active",
    })
    expect(state.rpcCalls[0].args).not.toHaveProperty("p_instructor_number_new")
  })

  it("identity update module never imports privileged admin client", () => {
    const source = readFileSync(join(ROOT, "lib/admin/identity-update.ts"), "utf8")
    const actions = readFileSync(join(ROOT, "lib/admin/identity-actions.ts"), "utf8")
    expect(source).not.toMatch(/createPrivilegedClient|from ["']@\/lib\/supabase\/admin["']/)
    expect(actions).not.toMatch(/createPrivilegedClient|from ["']@\/lib\/supabase\/admin["']/)
    expect(actions).toMatch(/^["']use server["']/m)
    expect(source).toMatch(/admin_update_student_identity/)
    expect(source).toMatch(/admin_update_instructor_identity/)
  })

  it("edit forms and status shortcuts never claim mock success without persistence", () => {
    // Students are edited on the full Edit Student page (atomic RPC).
    const studentFormSource = readFileSync(
      join(ROOT, "components/admin/students/student-edit-form.tsx"),
      "utf8",
    )
    const instructorFormSource = readFileSync(
      join(ROOT, "components/admin/instructors/instructor-edit-form.tsx"),
      "utf8",
    )
    const instructorDetails = readFileSync(
      join(ROOT, "components/admin/instructors/instructor-details.tsx"),
      "utf8",
    )
    const studentDetails = readFileSync(
      join(ROOT, "components/admin/students/student-details.tsx"),
      "utf8",
    )
    expect(studentFormSource).toMatch(/updateStudentDetailsAction/)
    expect(instructorFormSource).toMatch(/updateInstructorDetailsAction/)
    expect(studentFormSource).not.toMatch(/edit-mock/)
    expect(instructorFormSource).not.toMatch(/edit-mock/)
    expect(instructorDetails).not.toMatch(/updated in prototype/)
    expect(instructorDetails).toMatch(/updateInstructorIdentity/)
    expect(studentDetails).toMatch(/updateStudentIdentity/)
    expect(instructorDetails).toMatch(/buildInstructorIdentityFormData/)
    expect(studentDetails).toMatch(/buildStudentIdentityFormData/)
  })

  it("atomic RPC migration is SECURITY INVOKER with narrow EXECUTE grants", () => {
    const migration = readFileSync(
      join(
        ROOT,
        "supabase/migrations/20261015030411_identity_atomic_admin_update_rpc.sql",
      ),
      "utf8",
    )
    expect(migration).toMatch(/security invoker/i)
    expect(migration).toMatch(
      /create or replace function public\.admin_update_student_identity[\s\S]*?security invoker/i,
    )
    expect(migration).toMatch(
      /create or replace function public\.admin_update_instructor_identity[\s\S]*?security invoker/i,
    )
    expect(migration).toMatch(/grant execute[\s\S]*to authenticated/i)
    expect(migration).toMatch(/revoke all[\s\S]*from anon/i)
    expect(migration).not.toMatch(/grant execute[\s\S]*to anon/i)
    expect(migration).not.toMatch(/from auth\.users/)
  })
})
