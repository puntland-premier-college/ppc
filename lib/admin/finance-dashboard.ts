/**
 * Admin finance overview: what has been billed, collected and is still owed.
 * Reads with the admin session (RLS). Marks overdue invoices first so the
 * numbers reflect today (Africa/Mogadishu calendar).
 */

import type { SupabaseClient } from "@supabase/supabase-js"

import { eatToday } from "@/lib/finance/statement"
import { authorizeAdminCaller, type SessionLoader } from "@/lib/provisioning/authorize"
import { createClient } from "@/lib/supabase/server"

const MAX_ROWS = 5000

export type FinanceDashboard = {
  billed: number
  collected: number
  outstanding: number
  overdueAmount: number
  overdueCount: number
  discounts: number
  openInvoices: number
  collectionRate: number | null
  monthLabel: string
  collectedThisMonth: number
  thisMonthByMethod: Array<{ method: string; amount: number; count: number }>
  byProgram: Array<{ code: string; name: string; billed: number; collected: number; outstanding: number }>
  topDebtors: Array<{ studentNumber: string; name: string; balance: number; overdue: number }>
  recentPayments: Array<{ id: string; reference: string; studentName: string; amount: number; method: string; at: string }>
}

export type DashboardResult = { ok: true; dashboard: FinanceDashboard } | { ok: false; message: string }

type Row = Record<string, unknown>
const n = (v: unknown) => {
  const x = typeof v === "number" ? v : Number.parseFloat(String(v ?? "0"))
  return Number.isFinite(x) ? x : 0
}
const s = (v: unknown) => (typeof v === "string" ? v : v == null ? "" : String(v))
const one = (v: unknown): Row | null => (Array.isArray(v) ? ((v[0] as Row) ?? null) : ((v as Row) ?? null))
const r2 = (x: number) => Math.round(x * 100) / 100

/** Month of an instant in Mogadishu time, as YYYY-MM. */
function eatMonth(iso: string): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Africa/Mogadishu", year: "numeric", month: "2-digit" })
    .format(new Date(iso))
    .slice(0, 7)
}

export function buildDashboard(invoices: Row[], payments: Row[], today = eatToday()): FinanceDashboard {
  const live = invoices.filter((i) => !["draft", "cancelled"].includes(s(i.status)))
  const thisMonth = today.slice(0, 7)

  let billed = 0
  let outstanding = 0
  let overdueAmount = 0
  let overdueCount = 0
  let discounts = 0
  let openInvoices = 0
  const programs = new Map<string, FinanceDashboard["byProgram"][number]>()
  const debtors = new Map<string, FinanceDashboard["topDebtors"][number]>()

  for (const inv of live) {
    const balance = n(inv.balance)
    const due = s(inv.due_date)
    const overdue = balance > 0 && Boolean(due) && due < today
    billed += n(inv.amount)
    outstanding += balance
    discounts += n(inv.discount_amount)
    if (balance > 0) openInvoices += 1
    if (overdue) {
      overdueAmount += balance
      overdueCount += 1
    }

    const program = one(one(inv.fee_structures)?.programs)
    const code = s(program?.code) || "—"
    const p = programs.get(code) ?? { code, name: s(program?.name) || "Unknown program", billed: 0, collected: 0, outstanding: 0 }
    p.billed += n(inv.amount)
    p.collected += n(inv.amount_paid)
    p.outstanding += balance
    programs.set(code, p)

    if (balance > 0) {
      const sp = one(inv.student_profiles)
      const key = s(inv.student_id)
      const d = debtors.get(key) ?? {
        studentNumber: s(sp?.student_number),
        name: s(one(sp?.profiles)?.full_name) || "Student",
        balance: 0,
        overdue: 0,
      }
      d.balance += balance
      if (overdue) d.overdue += balance
      debtors.set(key, d)
    }
  }

  const successful = payments.filter((p) => s(p.status) === "successful")
  const collected = successful.reduce((t, p) => t + n(p.amount), 0)
  const methodTotals = new Map<string, { method: string; amount: number; count: number }>()
  let collectedThisMonth = 0
  for (const p of successful) {
    const at = s(p.completed_at) || s(p.created_at)
    if (at && eatMonth(at) === thisMonth) {
      collectedThisMonth += n(p.amount)
      const m = methodTotals.get(s(p.payment_method)) ?? { method: s(p.payment_method), amount: 0, count: 0 }
      m.amount += n(p.amount)
      m.count += 1
      methodTotals.set(m.method, m)
    }
  }

  const monthLabel = new Intl.DateTimeFormat("en-GB", { month: "long", year: "numeric", timeZone: "UTC" }).format(
    new Date(`${thisMonth}-01T00:00:00Z`),
  )

  return {
    billed: r2(billed),
    collected: r2(collected),
    outstanding: r2(outstanding),
    overdueAmount: r2(overdueAmount),
    overdueCount,
    discounts: r2(discounts),
    openInvoices,
    collectionRate: billed > 0 ? Math.round((collected / billed) * 1000) / 10 : null,
    monthLabel,
    collectedThisMonth: r2(collectedThisMonth),
    thisMonthByMethod: [...methodTotals.values()].map((m) => ({ ...m, amount: r2(m.amount) })).sort((a, b) => b.amount - a.amount),
    byProgram: [...programs.values()]
      .map((p) => ({ ...p, billed: r2(p.billed), collected: r2(p.collected), outstanding: r2(p.outstanding) }))
      .sort((a, b) => b.outstanding - a.outstanding),
    topDebtors: [...debtors.values()]
      .map((d) => ({ ...d, balance: r2(d.balance), overdue: r2(d.overdue) }))
      .sort((a, b) => b.balance - a.balance)
      .slice(0, 8),
    recentPayments: successful.slice(0, 8).map((p) => ({
      id: s(p.id),
      reference: s(p.payment_reference),
      studentName: s(one(one(p.student_profiles)?.profiles)?.full_name) || "Student",
      amount: n(p.amount),
      method: s(p.payment_method),
      at: s(p.completed_at) || s(p.created_at),
    })),
  }
}

export async function getFinanceDashboard(
  deps: { loadSession?: SessionLoader; createSessionClient?: () => Promise<SupabaseClient> } = {},
): Promise<DashboardResult> {
  const authz = await authorizeAdminCaller(deps.loadSession, { section: "finance", level: "view" })
  if (!authz.ok) return { ok: false, message: authz.message }
  try {
    const supabase = await (deps.createSessionClient ?? createClient)()
    // Persist overdue status so lists and the student view agree with the dashboard.
    await supabase.rpc("refresh_overdue_invoices")
    const [inv, pay] = await Promise.all([
      supabase
        .from("invoices")
        .select(
          "id, student_id, amount, amount_paid, balance, discount_amount, due_date, status, fee_structures ( programs ( code, name ) ), student_profiles ( student_number, profiles ( full_name ) )",
        )
        .range(0, MAX_ROWS - 1),
      supabase
        .from("payments")
        .select("id, payment_reference, amount, payment_method, status, completed_at, created_at, student_profiles ( profiles ( full_name ) )")
        .order("created_at", { ascending: false })
        .range(0, MAX_ROWS - 1),
    ])
    if (inv.error || pay.error) return { ok: false, message: "Finance figures could not be loaded." }
    return { ok: true, dashboard: buildDashboard((inv.data ?? []) as Row[], (pay.data ?? []) as Row[]) }
  } catch {
    return { ok: false, message: "Finance figures could not be loaded." }
  }
}
