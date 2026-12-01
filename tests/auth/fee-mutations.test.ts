import { readFileSync } from "node:fs"
import { join } from "node:path"
import { describe, expect, it } from "vitest"

import type { PortalSession } from "@/lib/auth/access"
import {
  runCreateFeeStructure,
  runSetFeeStructureStatus,
  runUpdateFeeStructure,
} from "@/lib/admin/fee-mutations"
import { mapFeeStatus, toDbFeeStatus } from "@/lib/admin/fee-shared"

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
  program?: { id: string } | null
  existing?: { id: string } | null
  lookupError?: { code?: string; message?: string } | null
  writeError?: { code?: string; message?: string } | null
  updateCount?: number
  inserts: Record<string, unknown>[]
  updates: { payload: Record<string, unknown> }[]
}

function createMockSessionClient(state: MockState) {
  return {
    from(table: string) {
      if (table === "programs") {
        return {
          select() {
            return {
              eq() {
                return {
                  maybeSingle: async () => ({
                    data: state.program ?? null,
                    error: null,
                  }),
                }
              },
            }
          },
        }
      }
      if (table === "fee_structures") {
        return {
          select() {
            return {
              eq() {
                return {
                  maybeSingle: async () => ({
                    data: state.existing ?? null,
                    error: state.lookupError ?? null,
                  }),
                }
              },
            }
          },
          insert(payload: Record<string, unknown>) {
            state.inserts.push(payload)
            return {
              select() {
                return {
                  maybeSingle: async () => {
                    if (state.writeError) {
                      return { data: null, error: state.writeError }
                    }
                    return { data: { id: "fee-uuid-1" }, error: null }
                  },
                }
              },
            }
          },
          update(payload: Record<string, unknown>, _opts?: { count?: string }) {
            return {
              eq: async () => {
                state.updates.push({ payload })
                if (state.writeError) {
                  return { data: null, error: state.writeError, count: 0 }
                }
                return {
                  data: null,
                  error: null,
                  count: state.updateCount ?? 1,
                }
              },
            }
          },
        }
      }
      throw new Error(`Unexpected table ${table}`)
    },
  }
}

function feeForm(overrides: Record<string, string> = {}): FormData {
  const fd = new FormData()
  const values = {
    programId: "program-uuid-1",
    name: "Tuition Fee",
    description: "Year 1 tuition",
    amount: "300",
    currency: "USD",
    status: "Active",
    ...overrides,
  }
  for (const [key, value] of Object.entries(values)) {
    fd.set(key, value)
  }
  return fd
}

describe("fee status mapping", () => {
  it("maps DB statuses to UI labels", () => {
    expect(mapFeeStatus("active")).toBe("Active")
    expect(mapFeeStatus("inactive")).toBe("Inactive")
    expect(mapFeeStatus("archived")).toBe("Archived")
  })

  it("maps UI statuses to DB values", () => {
    expect(toDbFeeStatus("Active")).toBe("active")
    expect(toDbFeeStatus("Inactive")).toBe("inactive")
    expect(toDbFeeStatus("Archived")).toBe("archived")
    expect(toDbFeeStatus("Scheduled")).toBe("inactive")
  })
})

describe("fee structure mutations", () => {
  it("rejects non-admin callers", async () => {
    const result = await runCreateFeeStructure(feeForm(), {
      loadSession: async () => session(["student"]),
    })
    expect(result.ok).toBe(false)
    if (!result.ok) expect(result.code).toBe("forbidden")
  })

  it("validates positive amount", async () => {
    const result = await runCreateFeeStructure(feeForm({ amount: "0" }), {
      loadSession: async () => session(["admin"]),
      createSessionClient: async () =>
        createMockSessionClient({
          program: { id: "program-uuid-1" },
          inserts: [],
          updates: [],
        }) as never,
    })
    expect(result.ok).toBe(false)
    if (!result.ok) {
      expect(result.code).toBe("validation")
      expect(result.message).toMatch(/greater than zero/i)
    }
  })

  it("creates a fee structure for admins", async () => {
    const state: MockState = {
      program: { id: "program-uuid-1" },
      inserts: [],
      updates: [],
    }
    const result = await runCreateFeeStructure(feeForm(), {
      loadSession: async () => session(["admin"]),
      createSessionClient: async () => createMockSessionClient(state) as never,
    })
    expect(result.ok).toBe(true)
    if (result.ok) expect(result.id).toBe("fee-uuid-1")
    expect(state.inserts[0]).toMatchObject({
      program_id: "program-uuid-1",
      name: "Tuition Fee",
      amount: 300,
      currency: "USD",
      status: "active",
    })
  })

  it("maps privilege errors to a clear message", async () => {
    const result = await runCreateFeeStructure(feeForm(), {
      loadSession: async () => session(["admin"]),
      createSessionClient: async () =>
        createMockSessionClient({
          program: { id: "program-uuid-1" },
          writeError: { code: "42501", message: "permission denied" },
          inserts: [],
          updates: [],
        }) as never,
    })
    expect(result.ok).toBe(false)
    if (!result.ok) {
      expect(result.code).toBe("privilege")
      expect(result.message).toMatch(/grants migration/i)
    }
  })

  it("updates an existing fee structure", async () => {
    const state: MockState = {
      program: { id: "program-uuid-1" },
      existing: { id: "fee-uuid-1" },
      inserts: [],
      updates: [],
    }
    const fd = feeForm({ id: "fee-uuid-1", name: "Updated Tuition", amount: "350.5" })
    const result = await runUpdateFeeStructure(fd, {
      loadSession: async () => session(["admin"]),
      createSessionClient: async () => createMockSessionClient(state) as never,
    })
    expect(result.ok).toBe(true)
    expect(state.updates[0]?.payload).toMatchObject({
      name: "Updated Tuition",
      amount: 350.5,
      status: "active",
    })
  })

  it("sets fee status", async () => {
    const state: MockState = {
      inserts: [],
      updates: [],
      updateCount: 1,
    }
    const fd = new FormData()
    fd.set("id", "fee-uuid-1")
    fd.set("status", "Inactive")
    const result = await runSetFeeStructureStatus(fd, {
      loadSession: async () => session(["admin"]),
      createSessionClient: async () => createMockSessionClient(state) as never,
    })
    expect(result.ok).toBe(true)
    expect(state.updates[0]?.payload).toEqual({ status: "inactive" })
  })
})

describe("fee_structures migration SQL", () => {
  it("grants select/insert/update without delete or anon", () => {
    const sql = readFileSync(
      join(
        ROOT,
        "supabase/migrations/20261016150000_fee_structures_admin_rls_and_grants.sql",
      ),
      "utf8",
    )
    expect(sql).toMatch(/fee_structures_admin_select/)
    expect(sql).toMatch(/fee_structures_admin_insert/)
    expect(sql).toMatch(/fee_structures_admin_update/)
    expect(sql).toMatch(/grant select on table public\.fee_structures to authenticated/)
    expect(sql).toMatch(/grant insert \(/)
    expect(sql).toMatch(/grant update \(/)
    expect(sql).not.toMatch(/grant delete/i)
    expect(sql).not.toMatch(/to anon/i)
    expect(sql).toMatch(/is_admin\(\)/)
  })
})
