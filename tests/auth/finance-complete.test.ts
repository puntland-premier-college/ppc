import type { SupabaseClient } from "@supabase/supabase-js"
import { describe, expect, it } from "vitest"

import { runGrantDiscount, runRevokeDiscount } from "@/lib/admin/discounts"
import { buildDashboard } from "@/lib/admin/finance-dashboard"
import { runVoidPayment } from "@/lib/admin/payment-mutations"
import { mapPaymentMethod, mapPaymentStatus, toDbPaymentMethod } from "@/lib/admin/payment-shared"
import type { PortalSession } from "@/lib/auth/access"
import { effectiveInvoiceStatus, summarize, type StatementInvoice } from "@/lib/finance/statement"

function session(roles: PortalSession["roles"]): PortalSession {
  return {
    userId: "admin-user-id",
    email: "admin@example.com",
    roles,
    displayName: "Admin",
    initials: "A",
    mustChangePassword: false,
  }
}

function rpcClient(calls: Array<{ name: string; args: unknown }>, error: { code?: string; message?: string } | null = null) {
  return async () =>
    ({
      rpc(name: string, args: unknown) {
        calls.push({ name, args })
        return Promise.resolve({ data: error ? null : { ok: true }, error })
      },
    }) as unknown as SupabaseClient
}

function fd(values: Record<string, string>) {
  const f = new FormData()
  for (const [k, v] of Object.entries(values)) f.set(k, v)
  return f
}

const admin = { loadSession: async () => session(["admin"]) }

describe("payment methods", () => {
  it("accepts mobile money, cash and bank", () => {
    expect(toDbPaymentMethod("Zaad")).toBe("zaad")
    expect(toDbPaymentMethod("EVC Plus")).toBe("evc_plus")
    expect(toDbPaymentMethod("cash")).toBe("cash")
    expect(toDbPaymentMethod("Bank transfer")).toBe("bank_transfer")
    expect(toDbPaymentMethod("bitcoin")).toBeNull()
    expect(mapPaymentMethod("bank_transfer")).toBe("Bank transfer")
    expect(mapPaymentStatus("voided")).toBe("Voided")
  })
})

describe("invoice status and statement totals", () => {
  it("marks unpaid invoices past due as overdue (EAT calendar date)", () => {
    expect(effectiveInvoiceStatus("unpaid", 100, "2026-11-30", "2026-12-02")).toBe("overdue")
    expect(effectiveInvoiceStatus("partially_paid", 50, "2026-12-02", "2026-12-02")).toBe("partially_paid")
    expect(effectiveInvoiceStatus("unpaid", 0, "2026-11-30", "2026-12-02")).toBe("paid")
    expect(effectiveInvoiceStatus("cancelled", 100, "2026-11-30", "2026-12-02")).toBe("cancelled")
  })

  it("ignores cancelled and draft invoices in totals", () => {
    const base: StatementInvoice = {
      id: "1",
      number: "INV-1",
      description: "Tuition",
      feeType: "tuition",
      period: "",
      gross: 300,
      discount: 150,
      amount: 150,
      paid: 50,
      balance: 100,
      dueDate: "2026-11-01",
      status: "overdue",
      createdAt: "",
    }
    const totals = summarize([
      base,
      { ...base, id: "2", status: "cancelled" },
      { ...base, id: "3", status: "draft" },
      { ...base, id: "4", status: "paid", discount: 0, amount: 200, paid: 200, balance: 0 },
    ])
    expect(totals).toEqual({ billed: 350, discounts: 150, paid: 250, balance: 100, overdue: 100, openInvoices: 1 })
  })
})

describe("finance dashboard", () => {
  it("adds up billed, collected, overdue, programs and debtors", () => {
    const invoices = [
      {
        student_id: "s1",
        amount: 150,
        amount_paid: 50,
        balance: 100,
        discount_amount: 150,
        due_date: "2026-11-01",
        status: "overdue",
        fee_structures: { programs: { code: "DIT", name: "Diploma IT" } },
        student_profiles: { student_number: "PPC-1", profiles: { full_name: "Amina" } },
      },
      {
        student_id: "s2",
        amount: 300,
        amount_paid: 300,
        balance: 0,
        discount_amount: 0,
        due_date: "2026-11-01",
        status: "paid",
        fee_structures: { programs: { code: "DIT", name: "Diploma IT" } },
        student_profiles: { student_number: "PPC-2", profiles: { full_name: "Omar" } },
      },
      { student_id: "s3", amount: 999, amount_paid: 0, balance: 999, status: "cancelled" },
    ]
    const payments = [
      { id: "p1", amount: 50, payment_method: "cash", status: "successful", completed_at: "2026-12-01T08:00:00Z" },
      { id: "p2", amount: 300, payment_method: "zaad", status: "successful", completed_at: "2026-11-15T08:00:00Z" },
      { id: "p3", amount: 70, payment_method: "zaad", status: "voided", completed_at: "2026-12-01T09:00:00Z" },
    ]
    const d = buildDashboard(invoices, payments, "2026-12-02")
    expect(d.billed).toBe(450)
    expect(d.collected).toBe(350)
    expect(d.outstanding).toBe(100)
    expect(d.overdueAmount).toBe(100)
    expect(d.overdueCount).toBe(1)
    expect(d.discounts).toBe(150)
    expect(d.collectedThisMonth).toBe(50)
    expect(d.thisMonthByMethod).toEqual([{ method: "cash", amount: 50, count: 1 }])
    expect(d.byProgram).toEqual([{ code: "DIT", name: "Diploma IT", billed: 450, collected: 350, outstanding: 100 }])
    expect(d.topDebtors).toEqual([{ studentNumber: "PPC-1", name: "Amina", balance: 100, overdue: 100 }])
    expect(d.recentPayments.map((p) => p.id)).toEqual(["p1", "p2"])
  })
})

describe("scholarships / discounts", () => {
  it("rejects non-admins before touching the database", async () => {
    const calls: Array<{ name: string; args: unknown }> = []
    const result = await runGrantDiscount(fd({ studentUserId: "u", kind: "percent", value: "50", reason: "Merit" }), {
      loadSession: async () => session(["student"]),
      createSessionClient: rpcClient(calls),
    })
    expect(result.ok).toBe(false)
    expect(calls).toHaveLength(0)
  })

  it("validates percent range, decimals and reason", async () => {
    const calls: Array<{ name: string; args: unknown }> = []
    const deps = { ...admin, createSessionClient: rpcClient(calls) }
    expect((await runGrantDiscount(fd({ studentUserId: "u", kind: "percent", value: "120", reason: "Merit" }), deps)).ok).toBe(false)
    expect((await runGrantDiscount(fd({ studentUserId: "u", kind: "fixed", value: "10.555", reason: "Merit" }), deps)).ok).toBe(false)
    expect((await runGrantDiscount(fd({ studentUserId: "u", kind: "fixed", value: "100", reason: "x" }), deps)).ok).toBe(false)
    expect((await runGrantDiscount(fd({ studentUserId: "u", kind: "other", value: "10", reason: "Merit" }), deps)).ok).toBe(false)
    expect(calls).toHaveLength(0)
  })

  it("grants through the admin RPC", async () => {
    const calls: Array<{ name: string; args: unknown }> = []
    const result = await runGrantDiscount(
      fd({ studentUserId: "u1", kind: "percent", value: "50", feeType: "tuition", reason: "Merit scholarship" }),
      { ...admin, createSessionClient: rpcClient(calls) },
    )
    expect(result.ok).toBe(true)
    expect(calls[0]?.name).toBe("admin_grant_discount")
    expect(calls[0]?.args).toMatchObject({ p_student_id: "u1", p_kind: "percent", p_value: 50, p_fee_type: "tuition" })
  })

  it("revokes through the admin RPC", async () => {
    const calls: Array<{ name: string; args: unknown }> = []
    const result = await runRevokeDiscount(fd({ discountId: "d1", reason: "Ended" }), {
      ...admin,
      createSessionClient: rpcClient(calls),
    })
    expect(result.ok).toBe(true)
    expect(calls[0]?.name).toBe("admin_revoke_discount")
  })
})

describe("void payment", () => {
  it("requires a reason of at least 5 characters", async () => {
    const calls: Array<{ name: string; args: unknown }> = []
    const result = await runVoidPayment(fd({ paymentId: "p1", reason: "oops" }), {
      ...admin,
      createSessionClient: rpcClient(calls),
    })
    expect(result.ok).toBe(false)
    expect(calls).toHaveLength(0)
  })

  it("voids through the admin RPC", async () => {
    const calls: Array<{ name: string; args: unknown }> = []
    const result = await runVoidPayment(fd({ paymentId: "p1", reason: "Duplicate entry" }), {
      ...admin,
      createSessionClient: rpcClient(calls),
    })
    expect(result.ok).toBe(true)
    expect(calls[0]).toEqual({ name: "admin_void_payment", args: { p_payment_id: "p1", p_reason: "Duplicate entry" } })
  })

  it("rejects non-admins", async () => {
    const calls: Array<{ name: string; args: unknown }> = []
    const result = await runVoidPayment(fd({ paymentId: "p1", reason: "Duplicate entry" }), {
      loadSession: async () => session(["student"]),
      createSessionClient: rpcClient(calls),
    })
    expect(result.ok).toBe(false)
    expect(calls).toHaveLength(0)
  })
})
