import { describe, expect, it } from "vitest"

import {
  buildFinanceReport,
  countBy,
  lastMonths,
  loadFinanceReport,
  monthLabel,
  monthOf,
  scoreBand,
} from "@/lib/admin/reports/insights"
import { parsePermissions } from "@/lib/admin/permissions"
import type { PortalSession } from "@/lib/auth/access"

describe("report helpers", () => {
  it("lists the last N months oldest first in Mogadishu time", () => {
    // 2026-12-31 22:30 UTC is already 1 Jan 2027 in Mogadishu (UTC+3).
    const months = lastMonths(3, new Date("2026-12-31T22:30:00Z"))
    expect(months).toEqual(["2026-11", "2026-12", "2027-01"])
    expect(monthLabel("2027-01")).toBe("Jan 27")
    expect(monthLabel("2026-11")).toBe("Nov")
  })

  it("reads month from a date or an instant", () => {
    expect(monthOf("2026-12-02")).toBe("2026-12")
    expect(monthOf("2026-11-30T22:00:00Z")).toBe("2026-12")
  })

  it("counts and sorts by key", () => {
    expect(countBy(["a", "b", "a"], (x) => x)).toEqual([
      { label: "a", value: 2 },
      { label: "b", value: 1 },
    ])
  })

  it("puts scores in bands", () => {
    expect(scoreBand(49.9)).toBe("0–49%")
    expect(scoreBand(50)).toBe("50–59%")
    expect(scoreBand(100)).toBe("80–100%")
  })
})

describe("finance report", () => {
  it("adds up billed, collected, owed, overdue and per-month methods", () => {
    const invoices = [
      {
        student_id: "s1",
        amount: 150,
        amount_paid: 100,
        balance: 50,
        discount_amount: 150,
        due_date: "2026-11-30",
        status: "overdue",
        fee_structures: { programs: { code: "DIT" } },
        student_profiles: { student_number: "PPC-2026-014", profiles: { full_name: "Exam Student" } },
      },
      { student_id: "s2", amount: 999, amount_paid: 0, balance: 999, status: "cancelled" },
    ]
    const payments = [
      { amount: 100, payment_method: "cash", status: "successful", completed_at: "2026-12-02T10:37:00Z" },
      { amount: 50, payment_method: "evc_plus", status: "voided", completed_at: "2026-12-02T10:38:00Z" },
    ]
    const r = buildFinanceReport(invoices, payments, "2026-12-03", ["2026-11", "2026-12"])
    expect(r).toMatchObject({ billed: 150, collected: 100, outstanding: 50, overdue: 50, discounts: 150, collectionRate: 66.7 })
    expect(r.methods).toEqual([{ key: "cash", label: "Cash" }])
    expect(r.byMonth).toEqual([
      { label: "2026-11", values: { cash: 0 } },
      { label: "2026-12", values: { cash: 100 } },
    ])
    expect(r.byProgram).toEqual([{ label: "DIT", billed: 150, collected: 100, outstanding: 50 }])
    expect(r.debtors).toEqual([{ studentNumber: "PPC-2026-014", name: "Exam Student", program: "DIT", balance: 50, overdue: 50 }])
  })

  it("needs the Reports permission", async () => {
    const session: PortalSession = {
      userId: "u",
      email: "u@ppc.test",
      roles: ["admin"],
      displayName: "U",
      initials: "U",
      mustChangePassword: false,
      adminPermissions: parsePermissions({ finance: "manage" }),
    }
    const r = await loadFinanceReport({
      loadSession: async () => session,
      createSessionClient: async () => {
        throw new Error("must not be called")
      },
    })
    expect(r.ok).toBe(false)
  })
})
