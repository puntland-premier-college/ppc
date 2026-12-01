import { beforeEach, describe, expect, it, vi } from "vitest"

const calls: string[] = []
const updateEq2 = vi.fn(async () => {
  calls.push("privileged-update")
  return { error: null }
})
const updateEq1 = vi.fn(() => ({ eq: updateEq2 }))
const update = vi.fn((payload: Record<string, unknown>) => {
  calls.push(`privileged-set:${JSON.stringify(payload)}`)
  return { eq: updateEq1 }
})
const privilegedFrom = vi.fn((table: string) => {
  calls.push(`privileged-from:${table}`)
  return { update }
})

const sessionFrom = vi.fn(() => {
  calls.push("session-from")
  return {
    update: () => {
      calls.push("session-update")
      return { eq: () => ({ eq: async () => ({ error: null }) }) }
    },
  }
})

const updateUser = vi.fn()
const getClaims = vi.fn()

vi.mock("next/navigation", () => ({
  redirect: (url: string) => {
    const error = new Error(`REDIRECT:${url}`)
    throw error
  },
}))

vi.mock("@/lib/auth/env", () => ({
  readPublicSupabaseEnv: () => ({ ok: true as const }),
  PUBLIC_SUPABASE_ENV_ERROR: "env",
}))

vi.mock("@/lib/supabase/server", () => ({
  createClient: async () => ({
    auth: { getClaims, updateUser },
    from: sessionFrom,
  }),
}))

vi.mock("@/lib/supabase/admin", () => ({
  createPrivilegedClient: () => {
    calls.push("create-privileged-client")
    return { from: privilegedFrom }
  },
}))

const STUDENT_ID = "11111111-1111-4111-8111-111111111111"

describe("trusted password unlock path", () => {
  beforeEach(() => {
    calls.length = 0
    vi.clearAllMocks()
    getClaims.mockResolvedValue({
      data: { claims: { sub: STUDENT_ID, email: "student@example.test" } },
      error: null,
    })
  })

  it("clears must_change_password via service-role client only after Auth password update succeeds", async () => {
    updateUser.mockResolvedValue({ error: null })
    const { updatePassword } = await import("@/lib/auth/actions")

    await expect(
      updatePassword(
        {},
        formData({ password: "new-password-1", confirm: "new-password-1" }),
      ),
    ).rejects.toThrow(/REDIRECT:\/student/)

    const authIndex = calls.indexOf("create-privileged-client")
    expect(updateUser).toHaveBeenCalledWith({ password: "new-password-1" })
    expect(authIndex).toBeGreaterThanOrEqual(0)
    expect(calls.indexOf("privileged-from:profiles")).toBeGreaterThan(authIndex)
    expect(update).toHaveBeenCalledWith({ must_change_password: false })
    expect(updateEq1).toHaveBeenCalledWith("id", STUDENT_ID)
    expect(updateEq2).toHaveBeenCalledWith("must_change_password", true)
    expect(calls).not.toContain("session-from")
    expect(calls).not.toContain("session-update")
  })

  it("does not clear the flag when Auth password update fails", async () => {
    updateUser.mockResolvedValue({ error: { code: "weak_password" } })
    const { updatePassword } = await import("@/lib/auth/actions")

    const result = await updatePassword(
      {},
      formData({ password: "new-password-1", confirm: "new-password-1" }),
    )

    expect(result.error).toBeTruthy()
    expect(calls).not.toContain("create-privileged-client")
    expect(sessionFrom).not.toHaveBeenCalled()
  })
})

describe("profile immutability actor rules", () => {
  it("lets service_role clear must_change_password when is_admin() is false", async () => {
    const { profileImmutableFieldChangeAllowed } = await import(
      "@/lib/auth/profile-immutability"
    )
    expect(
      profileImmutableFieldChangeAllowed(
        { isAdmin: false, currentUser: "service_role" },
        {
          idChanged: false,
          statusChanged: false,
          mustChangePasswordChanged: true,
        },
      ),
    ).toBe(true)
  })

  it("blocks an authenticated student from changing must_change_password, status, or id", async () => {
    const { profileImmutableFieldChangeAllowed } = await import(
      "@/lib/auth/profile-immutability"
    )
    const student = { isAdmin: false, currentUser: "authenticated" }
    expect(
      profileImmutableFieldChangeAllowed(student, {
        idChanged: false,
        statusChanged: false,
        mustChangePasswordChanged: true,
      }),
    ).toBe(false)
    expect(
      profileImmutableFieldChangeAllowed(student, {
        idChanged: false,
        statusChanged: true,
        mustChangePasswordChanged: false,
      }),
    ).toBe(false)
    expect(
      profileImmutableFieldChangeAllowed(student, {
        idChanged: true,
        statusChanged: false,
        mustChangePasswordChanged: false,
      }),
    ).toBe(false)
  })

  it("does not treat a client-supplied role string as service_role", async () => {
    const { profileImmutableFieldChangeAllowed } = await import(
      "@/lib/auth/profile-immutability"
    )
    // currentUser stays authenticated even if a form claims service_role.
    expect(
      profileImmutableFieldChangeAllowed(
        { isAdmin: false, currentUser: "authenticated" },
        {
          idChanged: false,
          statusChanged: false,
          mustChangePasswordChanged: true,
        },
      ),
    ).toBe(false)
  })

  it("still allows the existing admin session to change status", async () => {
    const { profileImmutableFieldChangeAllowed } = await import(
      "@/lib/auth/profile-immutability"
    )
    expect(
      profileImmutableFieldChangeAllowed(
        { isAdmin: true, currentUser: "authenticated" },
        {
          idChanged: false,
          statusChanged: true,
          mustChangePasswordChanged: false,
        },
      ),
    ).toBe(true)
  })
})

function formData(fields: Record<string, string>): FormData {
  const data = new FormData()
  for (const [key, value] of Object.entries(fields)) data.set(key, value)
  return data
}
