import { describe, expect, it } from "vitest"

import {
  deleteAccountPermanently,
  getDeleteBlockers,
  setAccountArchived,
} from "@/lib/admin/account-lifecycle"
import type { PortalSession } from "@/lib/auth/access"

function session(roles: PortalSession["roles"]): PortalSession {
  return { userId: "admin-1", email: "a@ppc.test", roles, displayName: "A", initials: "A", mustChangePassword: false }
}
const admin = async () => session(["admin"])

/** Session client stub: resolves the account id and answers RPCs from a table. */
function sessionClient(rpc: Record<string, { data?: unknown; error?: { message: string } | null }>, calls: string[] = []) {
  const chain = {
    select: () => chain,
    eq: () => chain,
    maybeSingle: async () => ({ data: { user_id: "user-9" }, error: null }),
  }
  return {
    from: () => chain,
    rpc: async (name: string, args: unknown) => {
      calls.push(`${name}:${JSON.stringify(args)}`)
      return rpc[name] ?? { data: null, error: null }
    },
  } as never
}

function adminClient(calls: string[], opts: { authError?: boolean } = {}) {
  return {
    storage: {
      from: (bucket: string) => ({
        remove: async (paths: string[]) => {
          calls.push(`remove:${bucket}:${paths.join(",")}`)
          return { error: null }
        },
      }),
    },
    auth: {
      admin: {
        deleteUser: async (id: string) => {
          calls.push(`deleteUser:${id}`)
          return { error: opts.authError ? { message: "boom" } : null }
        },
      },
    },
  } as never
}

describe("setAccountArchived", () => {
  it("refuses non-admins", async () => {
    const result = await setAccountArchived("student", "PPC-2026-001", true, { loadSession: async () => session(["instructor"]) })
    expect(result.ok).toBe(false)
  })

  it("archives through the admin RPC with the resolved user id", async () => {
    const calls: string[] = []
    const result = await setAccountArchived("instructor", "INS-2026-001", true, {
      loadSession: admin,
      createSessionClient: async () => sessionClient({}, calls),
    })
    expect(result).toMatchObject({ ok: true })
    expect(calls).toEqual(['admin_set_account_archived:{"p_user_id":"user-9","p_archived":true}'])
  })

  it("passes the database's own explanation through", async () => {
    const result = await setAccountArchived("student", "PPC-2026-001", true, {
      loadSession: admin,
      createSessionClient: async () =>
        sessionClient({ admin_set_account_archived: { error: { message: "you cannot archive your own account" } } }),
    })
    expect(result).toEqual({ ok: false, message: "You cannot archive your own account." })
  })
})

describe("getDeleteBlockers", () => {
  it("returns the records that must be kept", async () => {
    const result = await getDeleteBlockers("student", "PPC-2026-001", {
      loadSession: admin,
      createSessionClient: async () =>
        sessionClient({ admin_account_delete_blockers: { data: [{ item: "payments", total: "2" }] } }),
    })
    expect(result).toEqual({ ok: true, blockers: [{ item: "payments", total: 2 }] })
  })
})

describe("deleteAccountPermanently", () => {
  it("is refused while account provisioning is switched off", async () => {
    const result = await deleteAccountPermanently("student", "PPC-2026-001", "PPC-2026-001", { env: {}, loadSession: admin })
    expect(result.ok).toBe(false)
    expect(result.message).toMatch(/provisioning/i)
  })

  it("requires the exact account ID as confirmation", async () => {
    const result = await deleteAccountPermanently("student", "PPC-2026-001", "PPC-2026-002", {
      writesEnabled: true,
      loadSession: admin,
    })
    expect(result).toEqual({ ok: false, message: "Type the exact account ID to confirm." })
  })

  it("stops before touching files or the login when the database refuses", async () => {
    const calls: string[] = []
    const result = await deleteAccountPermanently("student", "PPC-2026-001", "ppc-2026-001", {
      writesEnabled: true,
      loadSession: admin,
      createSessionClient: async () =>
        sessionClient({
          admin_purge_account_records: {
            error: { message: "account has records that must be kept: payments (2). Archive it instead." },
          },
        }),
      createAdminClient: () => adminClient(calls),
    })
    expect(result.ok).toBe(false)
    expect(result.message).toMatch(/payments \(2\)/)
    expect(calls).toEqual([])
  })

  it("removes files per bucket, then the login account", async () => {
    const calls: string[] = []
    const result = await deleteAccountPermanently("student", "PPC-2026-001", "PPC-2026-001", {
      writesEnabled: true,
      loadSession: admin,
      createSessionClient: async () =>
        sessionClient({
          admin_purge_account_records: {
            data: ["admission-documents:admin/a/photo/x.png", "admission-documents:admin/a/cv/y.pdf", "evil-bucket:z"],
          },
        }),
      createAdminClient: () => adminClient(calls),
    })
    expect(result.ok).toBe(true)
    expect(calls).toEqual(["remove:admission-documents:admin/a/photo/x.png,admin/a/cv/y.pdf", "deleteUser:user-9"])
  })

  it("reports a retryable failure when the login account cannot be deleted", async () => {
    const result = await deleteAccountPermanently("instructor", "INS-2026-001", "INS-2026-001", {
      writesEnabled: true,
      loadSession: admin,
      createSessionClient: async () => sessionClient({ admin_purge_account_records: { data: [] } }),
      createAdminClient: () => adminClient([], { authError: true }),
    })
    expect(result.ok).toBe(false)
    expect(result.message).toMatch(/Retry/)
  })
})
