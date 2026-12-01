import { readFileSync } from "node:fs"
import { join } from "node:path"
import { describe, expect, it } from "vitest"

import type { PortalSession } from "@/lib/auth/access"
import {
  runCreateInvoice,
  runSetInvoiceStatus,
  runUpdateInvoice,
} from "@/lib/admin/invoice-mutations"
import {
  mapInvoiceStatus,
  toDbInvoiceStatus,
  toDbManualInvoiceStatus,
} from "@/lib/admin/invoice-shared"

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
  enrollment?: { id: string; student_id: string; status: string } | null
  fee?: { id: string; amount: number; currency: string; status: string } | null
  existing?: { id: string; amount_paid?: number; status?: string } | null
  openInvoice?: { id: string; invoice_number: string } | null
  invoiceNumbers?: string[]
  writeError?: { code?: string; message?: string } | null
  updateCount?: number
  inserts: Record<string, unknown>[]
  updates: { payload: Record<string, unknown> }[]
}

function createInvoiceSelectBuilder(state: MockState) {
  let mode: "numbers" | "existing" | "open" = "existing"
  const builder: {
    like: () => typeof builder
    order: () => typeof builder
    eq: () => typeof builder
    neq: () => typeof builder
    limit: (count?: number) => typeof builder | Promise<unknown>
    maybeSingle: () => Promise<{ data: unknown; error: null }>
  } = {
    like() {
      mode = "numbers"
      return builder
    },
    order() {
      return builder
    },
    eq() {
      return builder
    },
    neq() {
      mode = "open"
      return builder
    },
    limit(count?: number) {
      if (mode === "numbers") {
        return Promise.resolve({
          data: (state.invoiceNumbers ?? []).map((invoice_number) => ({
            invoice_number,
          })),
          error: null,
        })
      }
      if (mode === "open" || count === 1) {
        return {
          maybeSingle: async () => ({
            data: mode === "open" ? (state.openInvoice ?? null) : (state.existing ?? null),
            error: null,
          }),
        } as unknown as typeof builder
      }
      return builder
    },
    maybeSingle: async () => ({
      data: mode === "open" ? (state.openInvoice ?? null) : (state.existing ?? null),
      error: null,
    }),
  }
  return builder
}

function createMockSessionClient(state: MockState) {
  return {
    from(table: string) {
      if (table === "enrollments") {
        return {
          select() {
            return {
              eq() {
                return {
                  maybeSingle: async () => ({
                    data: state.enrollment ?? null,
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
                    data: state.fee ?? null,
                    error: null,
                  }),
                }
              },
            }
          },
        }
      }
      if (table === "invoices") {
        return {
          select(_cols?: string) {
            return createInvoiceSelectBuilder(state)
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
                    return {
                      data: {
                        id: "inv-uuid-1",
                        invoice_number: payload.invoice_number,
                      },
                      error: null,
                    }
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

function invoiceForm(overrides: Record<string, string> = {}): FormData {
  const fd = new FormData()
  const values = {
    enrollmentId: "enr-uuid-1",
    feeStructureId: "fee-uuid-1",
    description: "Semester 1 Tuition",
    amount: "300",
    currency: "USD",
    dueDate: "2026-10-15",
    status: "Unpaid",
    ...overrides,
  }
  for (const [key, value] of Object.entries(values)) {
    fd.set(key, value)
  }
  return fd
}

describe("invoice status mapping", () => {
  it("maps DB statuses to UI labels", () => {
    expect(mapInvoiceStatus("unpaid")).toBe("Unpaid")
    expect(mapInvoiceStatus("partially_paid")).toBe("Partially Paid")
    expect(mapInvoiceStatus("paid")).toBe("Paid")
    expect(mapInvoiceStatus("draft")).toBe("Draft")
  })

  it("maps UI statuses and rejects settlement-only statuses for manual set", () => {
    expect(toDbInvoiceStatus("Pending")).toBe("unpaid")
    expect(toDbInvoiceStatus("Unpaid")).toBe("unpaid")
    expect(toDbManualInvoiceStatus("Paid")).toBeNull()
    expect(toDbManualInvoiceStatus("Partially Paid")).toBeNull()
    expect(toDbManualInvoiceStatus("Cancelled")).toBe("cancelled")
  })
})

describe("invoice mutations", () => {
  it("rejects non-admin callers", async () => {
    const result = await runCreateInvoice(invoiceForm(), {
      loadSession: async () => session(["student"]),
    })
    expect(result.ok).toBe(false)
    if (!result.ok) expect(result.code).toBe("forbidden")
  })

  it("validates positive amount", async () => {
    const result = await runCreateInvoice(invoiceForm({ amount: "0" }), {
      loadSession: async () => session(["admin"]),
      createSessionClient: async () =>
        createMockSessionClient({
          enrollment: {
            id: "enr-uuid-1",
            student_id: "student-1",
            status: "active",
          },
          inserts: [],
          updates: [],
        }) as never,
    })
    expect(result.ok).toBe(false)
    if (!result.ok) expect(result.code).toBe("validation")
  })

  it("creates an invoice with generated number and no amount_paid write", async () => {
    const state: MockState = {
      enrollment: {
        id: "enr-uuid-1",
        student_id: "student-1",
        status: "active",
      },
      fee: {
        id: "fee-uuid-1",
        amount: 300,
        currency: "USD",
        status: "active",
      },
      invoiceNumbers: ["INV-2026-001"],
      inserts: [],
      updates: [],
    }
    const result = await runCreateInvoice(invoiceForm(), {
      loadSession: async () => session(["admin"]),
      createSessionClient: async () => createMockSessionClient(state) as never,
    })
    expect(result.ok).toBe(true)
    if (result.ok) {
      expect(result.id).toBe("inv-uuid-1")
      expect(result.invoiceNumber).toBe("INV-2026-002")
    }
    expect(state.inserts[0]).toMatchObject({
      student_id: "student-1",
      enrollment_id: "enr-uuid-1",
      fee_structure_id: "fee-uuid-1",
      amount: 300,
      status: "unpaid",
      invoice_number: "INV-2026-002",
    })
    expect(state.inserts[0]).not.toHaveProperty("amount_paid")
    expect(state.inserts[0]).not.toHaveProperty("balance")
  })

  it("maps privilege errors clearly", async () => {
    const result = await runCreateInvoice(invoiceForm(), {
      loadSession: async () => session(["admin"]),
      createSessionClient: async () =>
        createMockSessionClient({
          enrollment: {
            id: "enr-uuid-1",
            student_id: "student-1",
            status: "active",
          },
          fee: {
            id: "fee-uuid-1",
            amount: 300,
            currency: "USD",
            status: "active",
          },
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

  it("updates description without touching amount_paid", async () => {
    const state: MockState = {
      existing: { id: "inv-uuid-1", status: "unpaid", amount_paid: 0 },
      inserts: [],
      updates: [],
    }
    const fd = new FormData()
    fd.set("id", "inv-uuid-1")
    fd.set("description", "Updated tuition")
    fd.set("dueDate", "2026-11-01")
    fd.set("feeStructureId", "")
    const result = await runUpdateInvoice(fd, {
      loadSession: async () => session(["admin"]),
      createSessionClient: async () => createMockSessionClient(state) as never,
    })
    expect(result.ok).toBe(true)
    expect(state.updates[0]?.payload).toEqual({
      description: "Updated tuition",
      due_date: "2026-11-01",
      fee_structure_id: null,
    })
  })

  it("sets cancelled status manually", async () => {
    const state: MockState = {
      existing: { id: "inv-uuid-1", amount_paid: 0 },
      inserts: [],
      updates: [],
      updateCount: 1,
    }
    const fd = new FormData()
    fd.set("id", "inv-uuid-1")
    fd.set("status", "Cancelled")
    const result = await runSetInvoiceStatus(fd, {
      loadSession: async () => session(["admin"]),
      createSessionClient: async () => createMockSessionClient(state) as never,
    })
    expect(result.ok).toBe(true)
    expect(state.updates[0]?.payload).toEqual({ status: "cancelled" })
  })

  it("rejects manual Paid status", async () => {
    const fd = new FormData()
    fd.set("id", "inv-uuid-1")
    fd.set("status", "Paid")
    const result = await runSetInvoiceStatus(fd, {
      loadSession: async () => session(["admin"]),
      createSessionClient: async () =>
        createMockSessionClient({ inserts: [], updates: [] }) as never,
    })
    expect(result.ok).toBe(false)
    if (!result.ok) expect(result.code).toBe("validation")
  })
})

describe("invoices migration SQL", () => {
  it("grants admin select/insert/update without delete, anon, or amount_paid updates", () => {
    const sql = readFileSync(
      join(
        ROOT,
        "supabase/migrations/20261016160000_invoices_admin_rls_and_grants.sql",
      ),
      "utf8",
    )
    expect(sql).toMatch(/invoices_admin_select/)
    expect(sql).toMatch(/invoices_admin_insert/)
    expect(sql).toMatch(/invoices_admin_update/)
    expect(sql).toMatch(/grant select on table public\.invoices to authenticated/)
    expect(sql).toMatch(/grant insert \(/)
    expect(sql).toMatch(/grant update \(/)
    expect(sql).toMatch(/is_admin\(\)/)
    expect(sql).not.toMatch(/grant delete/i)
    expect(sql).not.toMatch(/to anon/i)
    const insertGrant = sql.match(
      /grant insert \(([\s\S]*?)\)\s+on table public\.invoices/i,
    )?.[1]
    const updateGrant = sql.match(
      /grant update \(([\s\S]*?)\)\s+on table public\.invoices/i,
    )?.[1]
    expect(insertGrant).toBeTruthy()
    expect(updateGrant).toBeTruthy()
    expect(insertGrant).not.toMatch(/amount_paid/)
    expect(updateGrant).not.toMatch(/amount_paid/)
    expect(updateGrant).not.toMatch(/\bamount\b/)
    const sqlWithoutComments = sql
      .split("\n")
      .filter((line) => !line.trimStart().startsWith("--"))
      .join("\n")
    expect(sqlWithoutComments).not.toMatch(/payment_transactions/)
    expect(sqlWithoutComments).not.toMatch(/public\.payments/)
  })
})
