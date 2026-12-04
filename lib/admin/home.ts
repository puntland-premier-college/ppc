/**
 * Admin home page data. Each block is loaded only when the signed-in admin's
 * role can view that section; a block that fails to load is left out instead of
 * breaking the page. Numbers come from live records only.
 */

import type { SupabaseClient } from "@supabase/supabase-js"

import { allows, type AdminPermissions } from "@/lib/admin/permissions"
import { buildFinanceReport, countBy, lastMonths, monthLabel } from "@/lib/admin/reports/insights"
import { getPortalSession } from "@/lib/auth/access"
import { ATTENDANCE_THRESHOLD } from "@/lib/attendance/shared"
import { createClient } from "@/lib/supabase/server"

type Row = Record<string, unknown>
const s = (v: unknown) => (typeof v === "string" ? v : v == null ? "" : String(v))
const n = (v: unknown) => {
  const x = typeof v === "number" ? v : Number.parseFloat(String(v ?? "0"))
  return Number.isFinite(x) ? x : 0
}
const one = (v: unknown): Row | null => (Array.isArray(v) ? ((v[0] as Row) ?? null) : ((v as Row) ?? null))
const LIMIT = 10000

export type AttentionItem = {
  key: string
  label: string
  detail: string
  count: number
  href: string
  tone: "bad" | "warn" | "info"
}

export type AdminHome = {
  can: {
    students: boolean
    instructors: boolean
    courses: boolean
    finance: boolean
    certificates: boolean
    exams: boolean
    reports: boolean
    manageStudents: boolean
    manageFinance: boolean
  }
  people: { students: number; activeStudents: number; instructors: number; courses: number } | null
  finance: {
    collectedThisMonth: number
    collected: number
    billed: number
    outstanding: number
    overdue: number
    collectionRate: number | null
    byMonth: Array<{ label: string; value: number }>
    recentPayments: Array<{ id: string; name: string; amount: number; method: string; at: string }>
  } | null
  attendance: { average: number | null; below: number; unmarked: number } | null
  studentsByProgram: Array<{ label: string; value: number }> | null
  recentStudents: Array<{ number: string; name: string; program: string; date: string; status: string }> | null
  attention: AttentionItem[]
}

const METHOD: Record<string, string> = { zaad: "Zaad", evc_plus: "EVC Plus", sahal: "Sahal", cash: "Cash", bank_transfer: "Bank" }

function canView(p: AdminPermissions | undefined, section: keyof AdminPermissions): boolean {
  return !p || allows(p[section], "view")
}
function canManage(p: AdminPermissions | undefined, section: keyof AdminPermissions): boolean {
  return !p || allows(p[section], "manage")
}

async function safe<T>(fn: () => Promise<T>): Promise<T | null> {
  try {
    return await fn()
  } catch {
    return null
  }
}

export async function loadAdminHome(createSessionClient: () => Promise<SupabaseClient> = createClient): Promise<AdminHome> {
  const session = await getPortalSession()
  const p = session?.adminPermissions
  const can = {
    students: canView(p, "students"),
    instructors: canView(p, "instructors"),
    courses: canView(p, "courses"),
    finance: canView(p, "finance"),
    certificates: canView(p, "certificates"),
    exams: canView(p, "exams"),
    reports: canView(p, "reports"),
    manageStudents: canManage(p, "students"),
    manageFinance: canManage(p, "finance"),
  }
  const sb = await createSessionClient()
  const today = new Intl.DateTimeFormat("en-CA", { timeZone: "Africa/Mogadishu" }).format(new Date())
  const attention: AttentionItem[] = []

  // ---- people ----
  const peoplePromise = safe(async () => {
    const [students, instructors, offerings, enrollments] = await Promise.all([
      sb.from("student_profiles").select("user_id, student_number, status, admission_date, created_at, profiles ( full_name )").order("created_at", { ascending: false }).range(0, LIMIT),
      can.instructors ? sb.from("instructor_profiles").select("status").range(0, LIMIT) : Promise.resolve({ data: [] }),
      can.courses ? sb.from("course_offerings").select("status").range(0, LIMIT) : Promise.resolve({ data: [] }),
      sb.from("enrollments").select("student_id, status, enrollment_date, programs ( code, name )").order("enrollment_date", { ascending: false }).range(0, LIMIT),
    ])
    return { students: (students.data ?? []) as Row[], instructors: (instructors.data ?? []) as Row[], offerings: (offerings.data ?? []) as Row[], enrollments: (enrollments.data ?? []) as Row[] }
  })

  // ---- finance ----
  const financePromise = can.finance
    ? safe(async () => {
        await sb.rpc("refresh_overdue_invoices").then(() => undefined, () => undefined)
        const [inv, pay] = await Promise.all([
          sb.from("invoices").select("student_id, amount, amount_paid, balance, discount_amount, due_date, status, fee_structures ( programs ( code ) ), student_profiles ( student_number, profiles ( full_name ) )").range(0, LIMIT),
          sb.from("payments").select("id, amount, payment_method, status, completed_at, created_at, student_profiles ( profiles ( full_name ) )").order("created_at", { ascending: false }).range(0, LIMIT),
        ])
        if (inv.error || pay.error) return null
        return { invoices: (inv.data ?? []) as Row[], payments: (pay.data ?? []) as Row[] }
      })
    : Promise.resolve(null)

  const attendancePromise = can.students || can.courses ? safe(async () => (await sb.rpc("admin_attendance_overview")).data as Row[] | null) : Promise.resolve(null)
  const applicationsPromise = can.students
    ? safe(async () => (await sb.from("admission_records").select("id", { count: "exact", head: true }).eq("source", "online").eq("status", "submitted").not("submitted_at", "is", null)).count ?? 0)
    : Promise.resolve(null)
  const draftsPromise = can.students
    ? safe(async () => (await sb.from("admission_records").select("id", { count: "exact", head: true }).eq("status", "draft")).count ?? 0)
    : Promise.resolve(null)
  const instructorDraftsPromise = can.instructors
    ? safe(async () => (await sb.from("instructor_admission_records").select("id", { count: "exact", head: true }).eq("status", "draft")).count ?? 0)
    : Promise.resolve(null)
  const markingPromise = can.exams
    ? safe(async () => (await sb.from("exam_attempts").select("id", { count: "exact", head: true }).eq("status", "submitted")).count ?? 0)
    : Promise.resolve(null)
  const certReadyPromise = can.certificates
    ? safe(async () => {
        const [enr, issued] = await Promise.all([
          sb.from("enrollments").select("id, student_id, program_id, status, enrollment_date").range(0, LIMIT),
          sb.from("certificates").select("enrollment_id").eq("status", "issued").range(0, LIMIT),
        ])
        const rows = (enr.data ?? []) as Row[]
        const issuedSet = new Set(((issued.data ?? []) as Row[]).map((r) => s(r.enrollment_id)))
        const key = (r: Row) => `${s(r.student_id)}|${s(r.program_id)}`
        const certified = new Set(rows.filter((r) => issuedSet.has(s(r.id))).map(key))
        return rows.filter((e) => {
          if (s(e.status) !== "completed" || certified.has(key(e))) return false
          return !rows.some(
            (o) => s(o.id) !== s(e.id) && key(o) === key(e) &&
              (["pending", "active", "suspended"].includes(s(o.status)) || (s(o.status) === "completed" && s(o.enrollment_date) > s(e.enrollment_date))),
          )
        }).length
      })
    : Promise.resolve(null)

  const [people, fin, att, drafts, instructorDrafts, marking, certReady, applications] = await Promise.all([
    peoplePromise,
    financePromise,
    attendancePromise,
    draftsPromise,
    instructorDraftsPromise,
    markingPromise,
    certReadyPromise,
    applicationsPromise,
  ])

  // ---- shape ----
  let finance: AdminHome["finance"] = null
  if (fin) {
    const months = lastMonths(6)
    const report = buildFinanceReport(fin.invoices, fin.payments, today, months)
    const thisMonth = months[months.length - 1]
    const ok = fin.payments.filter((x) => s(x.status) === "successful")
    finance = {
      collectedThisMonth: Object.values(report.byMonth.find((m) => m.label === thisMonth)?.values ?? {}).reduce((t, v) => t + v, 0),
      collected: report.collected,
      billed: report.billed,
      outstanding: report.outstanding,
      overdue: report.overdue,
      collectionRate: report.collectionRate,
      byMonth: report.byMonth.map((m) => ({ label: monthLabel(m.label), value: Math.round(Object.values(m.values).reduce((t, v) => t + v, 0) * 100) / 100 })),
      recentPayments: ok.slice(0, 5).map((x) => ({
        id: s(x.id),
        name: s(one(one(x.student_profiles)?.profiles)?.full_name) || "Student",
        amount: n(x.amount),
        method: METHOD[s(x.payment_method)] ?? s(x.payment_method),
        at: s(x.completed_at) || s(x.created_at),
      })),
    }
    const overdueInvoices = fin.invoices.filter((i) => n(i.balance) > 0 && s(i.due_date) && s(i.due_date) < today && !["draft", "cancelled"].includes(s(i.status)))
    if (overdueInvoices.length) {
      attention.push({
        key: "overdue",
        label: "Overdue invoices",
        detail: `USD ${report.overdue.toLocaleString("en-US")} past the due date`,
        count: overdueInvoices.length,
        href: "/admin/reports/finance",
        tone: "bad",
      })
    }
  }

  let attendance: AdminHome["attendance"] = null
  if (att) {
    const withAvg = att.filter((r) => r.average_percent != null)
    attendance = {
      average: withAvg.length ? Math.round((10 * withAvg.reduce((t, r) => t + n(r.average_percent), 0)) / withAvg.length) / 10 : null,
      below: att.reduce((t, r) => t + n(r.below_threshold), 0),
      unmarked: att.reduce((t, r) => t + n(r.unmarked), 0),
    }
    if (attendance.below) {
      attention.push({ key: "low-att", label: `Students below ${ATTENDANCE_THRESHOLD}% attendance`, detail: "They may need a warning or support", count: attendance.below, href: "/admin/reports/attendance", tone: "bad" })
    }
    if (attendance.unmarked) {
      attention.push({ key: "unmarked", label: "Attendance not taken", detail: "Student marks missing from held classes", count: attendance.unmarked, href: "/admin/attendance", tone: "warn" })
    }
  }
  if (marking) attention.push({ key: "marking", label: "Exams waiting to be marked", detail: "Submitted answers not graded yet", count: marking, href: "/admin/exams", tone: "warn" })
  if (applications) attention.push({ key: "applications", label: "New online applications", detail: "Sent from the college website", count: applications, href: "/admin/students/applications", tone: "warn" })
  if (drafts) attention.push({ key: "drafts", label: "Unfinished student registrations", detail: "Saved drafts not registered yet", count: drafts, href: "/admin/students/drafts", tone: "info" })
  if (instructorDrafts) attention.push({ key: "idrafts", label: "Unfinished instructor registrations", detail: "Saved drafts not registered yet", count: instructorDrafts, href: "/admin/instructors/drafts", tone: "info" })
  if (certReady) attention.push({ key: "certs", label: "Certificates ready to issue", detail: "Students who completed their program", count: certReady, href: "/admin/certificates", tone: "info" })

  let studentsByProgram: AdminHome["studentsByProgram"] = null
  let recentStudents: AdminHome["recentStudents"] = null
  let peopleBlock: AdminHome["people"] = null
  if (people) {
    const live = people.students.filter((r) => s(r.status) !== "archived")
    const latest = new Map<string, Row>()
    for (const e of people.enrollments) if (!latest.has(s(e.student_id))) latest.set(s(e.student_id), e)
    peopleBlock = {
      students: live.length,
      activeStudents: live.filter((r) => s(r.status) === "active").length,
      instructors: people.instructors.filter((r) => s(r.status) === "active").length,
      courses: people.offerings.filter((r) => s(r.status) === "active").length,
    }
    studentsByProgram = countBy(live, (r) => s(one(latest.get(s(r.user_id))?.programs)?.code) || "No program").slice(0, 6)
    recentStudents = live.slice(0, 5).map((r) => ({
      number: s(r.student_number),
      name: s(one(r.profiles)?.full_name) || s(r.student_number),
      program: s(one(latest.get(s(r.user_id))?.programs)?.code) || "—",
      date: s(r.admission_date) || s(r.created_at).slice(0, 10),
      status: s(r.status),
    }))
    const pending = people.enrollments.filter((e) => s(e.status) === "pending").length
    if (pending && can.students) {
      attention.push({ key: "pending", label: "Pending enrollments", detail: "Waiting to be activated", count: pending, href: "/admin/students", tone: "info" })
    }
  }

  const order = { bad: 0, warn: 1, info: 2 }
  attention.sort((a, b) => order[a.tone] - order[b.tone])

  return {
    can,
    people: peopleBlock,
    finance,
    attendance,
    studentsByProgram: can.students ? studentsByProgram : null,
    recentStudents: can.students ? recentStudents : null,
    attention,
  }
}

