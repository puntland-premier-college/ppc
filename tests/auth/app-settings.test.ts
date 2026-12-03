import type { SupabaseClient } from "@supabase/supabase-js"
import { describe, expect, it } from "vitest"

import type { PortalSession } from "@/lib/auth/access"
import { runChangeMyPassword, runSaveSettings, runUpdateMyProfile } from "@/lib/settings/mutations"
import {
  DEFAULT_PAYMENTS,
  normalizeCertificates,
  normalizeCollege,
  normalizePayments,
  readCollege,
  readPayments,
  visibleChannels,
} from "@/lib/settings/schema"

function session(roles: PortalSession["roles"], email: string | null = "admin@ppc.test"): PortalSession {
  return { userId: "u1", email, roles, displayName: "Admin", initials: "A", mustChangePassword: false }
}
const admin = { loadSession: async () => session(["admin"]) }

type Call = { name: string; args: unknown }
function rpcClient(calls: Call[], error: { code?: string; message?: string } | null = null) {
  return async () =>
    ({
      rpc(name: string, args: unknown) {
        calls.push({ name, args })
        return Promise.resolve({ data: error ? null : { ok: true }, error })
      },
      auth: {
        updateUser: async (args: unknown) => {
          calls.push({ name: "updateUser", args })
          return { error: null }
        },
      },
      from() {
        return {
          update(payload: unknown) {
            calls.push({ name: "profiles.update", args: payload })
            return { eq: () => ({ select: async () => ({ data: [{ id: "u1" }], error: null }) }) }
          },
        }
      },
    }) as unknown as SupabaseClient
}
const fd = (o: Record<string, string>) => {
  const f = new FormData()
  for (const [k, v] of Object.entries(o)) f.set(k, v)
  return f
}

describe("settings validation", () => {
  it("validates college details", () => {
    expect(normalizeCollege({ name: "PPC", shortName: "PPC" }).ok).toBe(true)
    expect(normalizeCollege({ name: "", shortName: "PPC" }).ok).toBe(false)
    expect(normalizeCollege({ name: "Puntland Premier College", shortName: "PPC", email: "nope" }).ok).toBe(false)
    expect(normalizeCollege({ name: "Puntland Premier College", shortName: "PPC", website: "javascript:alert(1)" }).ok).toBe(false)
    expect(normalizeCollege({ name: "Puntland Premier College", shortName: "PPC", phone: "+252 90 7000000" }).ok).toBe(true)
  })

  it("requires an account for every payment method that is turned on", () => {
    const channels = DEFAULT_PAYMENTS.channels.map((c) => (c.method === "zaad" ? { ...c, enabled: true, account: "" } : c))
    const result = normalizePayments({ channels, instructions: [] })
    expect(result.ok).toBe(false)
    if (!result.ok) expect(result.message).toMatch(/Zaad/)
  })

  it("ignores unknown payment methods and empty instruction lines", () => {
    const result = normalizePayments({
      channels: [...DEFAULT_PAYMENTS.channels, { method: "bitcoin", enabled: true, account: "x" }],
      instructions: ["Pay", "", "  ", "Keep the slip"],
    })
    expect(result.ok).toBe(true)
    if (result.ok) {
      expect(result.value.channels.map((c) => c.method)).toEqual(["zaad", "evc_plus", "sahal", "bank_transfer", "cash"])
      expect(result.value.instructions).toEqual(["Pay", "Keep the slip"])
    }
  })

  it("needs at least one method turned on", () => {
    const channels = DEFAULT_PAYMENTS.channels.map((c) => ({ ...c, enabled: false }))
    expect(normalizePayments({ channels, instructions: [] }).ok).toBe(false)
  })

  it("only shows students methods that are on and filled in", () => {
    expect(visibleChannels(DEFAULT_PAYMENTS).map((c) => c.method)).toEqual(["cash"])
  })

  it("requires titles on both certificate signature lines", () => {
    expect(normalizeCertificates({ placeLine: "Garowe", signatories: [{ title: "Registrar" }, { title: "" }] }).ok).toBe(false)
    expect(
      normalizeCertificates({ placeLine: "", signatories: [{ title: "Registrar" }, { title: "President", name: "Dr. A" }] }).ok,
    ).toBe(true)
  })

  it("falls back to defaults when stored data is missing or broken", () => {
    expect(readCollege(undefined).name).toBe("Puntland Premier College")
    expect(readCollege({ city: "Garowe" }).city).toBe("Garowe")
    expect(readPayments({ channels: "broken" })).toEqual(DEFAULT_PAYMENTS)
  })
})

describe("saving settings", () => {
  it("rejects non-admins before calling the database", async () => {
    const calls: Call[] = []
    const r = await runSaveSettings("college", JSON.stringify({ name: "PPC College", shortName: "PPC" }), {
      loadSession: async () => session(["student"]),
      createSessionClient: rpcClient(calls),
    })
    expect(r.ok).toBe(false)
    expect(calls).toHaveLength(0)
  })

  it("does not save invalid data", async () => {
    const calls: Call[] = []
    const r = await runSaveSettings("college", JSON.stringify({ name: "", shortName: "" }), {
      ...admin,
      createSessionClient: rpcClient(calls),
    })
    expect(r.ok).toBe(false)
    expect(calls).toHaveLength(0)
  })

  it("saves the cleaned value through the admin RPC", async () => {
    const calls: Call[] = []
    const r = await runSaveSettings("college", JSON.stringify({ name: "  Puntland Premier College ", shortName: "PPC", extra: "x" }), {
      ...admin,
      createSessionClient: rpcClient(calls),
    })
    expect(r.ok).toBe(true)
    expect(calls[0]?.name).toBe("admin_update_setting")
    const args = calls[0]?.args as { p_key: string; p_value: Record<string, unknown> }
    expect(args.p_key).toBe("college")
    expect(args.p_value.name).toBe("Puntland Premier College")
    expect(args.p_value).not.toHaveProperty("extra")
  })
})

describe("my account", () => {
  it("updates only name and phone of the signed-in user", async () => {
    const calls: Call[] = []
    const r = await runUpdateMyProfile(fd({ fullName: "Local Admin", phone: "+252 90 1234567" }), {
      ...admin,
      createSessionClient: rpcClient(calls),
    })
    expect(r.ok).toBe(true)
    expect(calls[0]).toEqual({ name: "profiles.update", args: { full_name: "Local Admin", phone: "+252 90 1234567" } })
  })

  it("refuses a wrong current password", async () => {
    const calls: Call[] = []
    const r = await runChangeMyPassword(
      fd({ currentPassword: "wrong", newPassword: "NewPass2026", confirmPassword: "NewPass2026" }),
      { ...admin, createSessionClient: rpcClient(calls), verifyPassword: async () => false },
    )
    expect(r.ok).toBe(false)
    if (!r.ok) expect(r.message).toMatch(/current password/)
    expect(calls).toHaveLength(0)
  })

  it("checks length, letters+numbers and matching before anything else", async () => {
    const deps = { ...admin, createSessionClient: rpcClient([]), verifyPassword: async () => true }
    expect((await runChangeMyPassword(fd({ currentPassword: "a", newPassword: "short1", confirmPassword: "short1" }), deps)).ok).toBe(false)
    expect((await runChangeMyPassword(fd({ currentPassword: "a", newPassword: "onlyletters", confirmPassword: "onlyletters" }), deps)).ok).toBe(false)
    expect((await runChangeMyPassword(fd({ currentPassword: "a", newPassword: "NewPass2026", confirmPassword: "NewPass2027" }), deps)).ok).toBe(false)
  })

  it("changes the password after verifying the current one", async () => {
    const calls: Call[] = []
    let checked = ""
    const r = await runChangeMyPassword(
      fd({ currentPassword: "OldPass2026", newPassword: "NewPass2026", confirmPassword: "NewPass2026" }),
      {
        ...admin,
        createSessionClient: rpcClient(calls),
        verifyPassword: async (email) => {
          checked = email
          return true
        },
      },
    )
    expect(r.ok).toBe(true)
    expect(checked).toBe("admin@ppc.test")
    expect(calls).toEqual([{ name: "updateUser", args: { password: "NewPass2026" } }])
  })
})

describe("payment change history", () => {
  it("describes what changed in plain words", async () => {
    const { describePaymentChanges } = await import("@/lib/settings/schema")
    expect(describePaymentChanges(null, DEFAULT_PAYMENTS)).toEqual(["Payment methods saved for the first time."])
    const after = {
      ...DEFAULT_PAYMENTS,
      channels: DEFAULT_PAYMENTS.channels.map((c) => (c.method === "zaad" ? { ...c, enabled: true, account: "123456" } : c)),
    }
    const lines = describePaymentChanges(DEFAULT_PAYMENTS, after)
    expect(lines).toContain("Zaad turned on.")
    expect(lines).toContain("Zaad merchant number: (empty) → 123456.")
    expect(describePaymentChanges(after, after)).toEqual(["Saved with no visible changes."])
  })
})
