import { beforeEach, describe, expect, it, vi } from "vitest"

const updateEq2 = vi.fn()
const updateEq1 = vi.fn(() => ({ eq: updateEq2 }))
const update = vi.fn(() => ({ eq: updateEq1 }))
const from = vi.fn(() => ({ update }))

vi.mock("@/lib/supabase/admin", () => ({
  createPrivilegedClient: vi.fn(() => ({ from })),
}))

describe("clearMustChangePasswordForUser", () => {
  beforeEach(() => {
    vi.clearAllMocks()
    updateEq2.mockResolvedValue({ error: null })
  })

  it("updates must_change_password via privileged client only", async () => {
    const { clearMustChangePasswordForUser } = await import(
      "@/lib/auth/clear-must-change-password"
    )
    const { createPrivilegedClient } = await import("@/lib/supabase/admin")

    const result = await clearMustChangePasswordForUser(
      "00000000-0000-4000-8000-000000000001",
    )

    expect(result).toEqual({ ok: true })
    expect(createPrivilegedClient).toHaveBeenCalledTimes(1)
    expect(from).toHaveBeenCalledWith("profiles")
    expect(update).toHaveBeenCalledWith({ must_change_password: false })
    expect(updateEq1).toHaveBeenCalledWith(
      "id",
      "00000000-0000-4000-8000-000000000001",
    )
    expect(updateEq2).toHaveBeenCalledWith("must_change_password", true)
  })

  it("rejects empty user id", async () => {
    const { clearMustChangePasswordForUser } = await import(
      "@/lib/auth/clear-must-change-password"
    )
    const result = await clearMustChangePasswordForUser("  ")
    expect(result.ok).toBe(false)
  })
})
