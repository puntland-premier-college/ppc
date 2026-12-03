/**
 * Admin report data: loads raw rows with the admin session (RLS) and aggregates
 * them in plain functions that are easy to test. Every loader is gated by the
 * "reports" permission. Counts are never estimated.
 */

import type { SupabaseClient } from "@supabase/supabase-js"

import { attendancePercent, ATTENDANCE_THRESHOLD } from "@/lib/attendance/shared"
import { authorizeAdminCaller, type SessionLoader } from "@/lib/provisioning/authorize"
import { createClient } from "@/lib/supabase/server"

type Row = Record<string, unknown>
type Result<T> = { ok: true; data: T } | { ok: false; message: string }
type Deps = { loadSession?: SessionLoader; createSessionClient?: () => Promise<SupabaseClient> }

const s = (v: unknown) => (typeof v === "string" ? v : v == null ? "" : String(v))
const n = (v: unknown) => {
  const x = typeof v === "number" ? v : Number.parseFloat(String(v ?? "0"))
  return Number.isFinite(x) ? x : 0
}
const one = (v: unknown): Row | null => (Array.isArray(v) ? ((v[0] as Row) ?? null) : ((v as Row) ?? null))
const r1 = (x: number) => Math.round(x * 10) / 10
const r2 = (x: number) => Math.round(x * 100) / 100
const LIMIT = 10000

async function start(deps: Deps): Promise<{ ok: true; supabase: SupabaseClient } | { ok: false; message: string }> {
  const authz = await authorizeAdminCaller(deps.loadSession, { section: "reports", level: "view" })
  if (!authz.ok) return { ok: false, message: authz.message }
  return { ok: true, supabase: await (deps.createSessionClient ?? createClient)() }
}

/* ------------------------------- helpers -------------------------------- */

/** Last `count` months as YYYY-MM (oldest first), in Mogadishu time. */
export function lastMonths(count: number, now = new Date()): string[] {
  const ym = new Intl.DateTimeFormat("en-CA", { timeZone: "Africa/Mogadishu", year: "numeric", month: "2-digit" })
    .format(now)
    .slice(0, 7)
  const [y, m] = ym.split("-").map(Number)
  const out: string[] = []
  for (let i = count - 1; i >= 0; i--) {
    const d = new Date(Date.UTC(y, m - 1 - i, 1))
    out.push(`${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, "0")}`)
  }
  return out
}

export function monthLabel(ym: string): string {
  const [y, m] = ym.split("-").map(Number)
  return new Intl.DateTimeFormat("en-GB", { month: "short", timeZone: "UTC" }).format(new Date(Date.UTC(y, m - 1, 1))) +
    (m === 1 ? ` ${String(y).slice(2)}` : "")
}

/** Month (YYYY-MM) of a date or timestamp in Mogadishu time. */
export function monthOf(value: string): string {
  if (/^\d{4}-\d{2}-\d{2}$/.test(value)) return value.slice(0, 7)
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Africa/Mogadishu", year: "numeric", month: "2-digit" })
    .format(new Date(value))
    .slice(0, 7)
}

export function countBy<T>(items: T[], key: (item: T) => string): Array<{ label: string; value: number }> {
  const map = new Map<string, number>()
  for (const it of items) map.set(key(it), (map.get(key(it)) ?? 0) + 1)
  return [...map.entries()].map(([label, value]) => ({ label, value })).sort((a, b) => b.value - a.value)
}

const titleCase = (v: string) => (v ? v.replace(/_/g, " ").replace(/\b\w/g, (c) => c.toUpperCase()) : "Not set")

/* -------------------------------- overview ------------------------------- */

export type ReportsOverview = {
  students: number
  activeStudents: number
  instructors: number
  activeCourses: number
  billed: number
  collected: number
  collectionRate: number | null
  attendanceAverage: number | null
  certificates: number
}

export async function loadReportsOverview(deps: Deps = {}): Promise<Result<ReportsOverview>> {
  const st = await start(deps)
  if (!st.ok) return st
  const sb = st.supabase
  try {
    const [students, instructors, offerings, invoices, payments, certs, attendance] = await Promise.all([
      sb.from("student_profiles").select("status").range(0, LIMIT),
      sb.from("instructor_profiles").select("status").range(0, LIMIT),
      sb.from("course_offerings").select("status").range(0, LIMIT),
      sb.from("invoices").select("amount, status").range(0, LIMIT),
      sb.from("payments").select("amount, status").range(0, LIMIT),
      sb.from("certificates").select("status").range(0, LIMIT),
      sb.rpc("admin_attendance_overview"),
    ])
    const liveInvoices = (invoices.data ?? []).filter((r) => !["draft", "cancelled"].includes(s((r as Row).status)))
    const billed = liveInvoices.reduce((t, r) => t + n((r as Row).amount), 0)
    const collected = (payments.data ?? []).filter((r) => s((r as Row).status) === "successful").reduce((t, r) => t + n((r as Row).amount), 0)
    const att = ((attendance.data ?? []) as Row[]).filter((r) => r.average_percent != null)
    return {
      ok: true,
      data: {
        students: (students.data ?? []).filter((r) => s((r as Row).status) !== "archived").length,
        activeStudents: (students.data ?? []).filter((r) => s((r as Row).status) === "active").length,
        instructors: (instructors.data ?? []).filter((r) => s((r as Row).status) === "active").length,
        activeCourses: (offerings.data ?? []).filter((r) => s((r as Row).status) === "active").length,
        billed: r2(billed),
        collected: r2(collected),
        collectionRate: billed > 0 ? r1((collected / billed) * 100) : null,
        attendanceAverage: att.length ? r1(att.reduce((t, r) => t + n(r.average_percent), 0) / att.length) : null,
        certificates: (certs.data ?? []).filter((r) => s((r as Row).status) === "issued").length,
      },
    }
  } catch {
    return { ok: false, message: "The overview could not be loaded." }
  }
}

/* -------------------------------- students ------------------------------- */

export type StudentsReport = {
  total: number
  byStatus: Array<{ label: string; value: number }>
  byProgram: Array<{ label: string; value: number }>
  byGender: Array<{ label: string; value: number }>
  byLevel: Array<{ label: string; value: number }>
  newByMonth: Array<{ label: string; values: Record<string, number> }>
  enrollmentStatus: Array<{ label: string; value: number }>
}

export async function loadStudentsReport(deps: Deps = {}): Promise<Result<StudentsReport>> {
  const st = await start(deps)
  if (!st.ok) return st
  const sb = st.supabase
  try {
    const [students, enrollments, admissions] = await Promise.all([
      sb.from("student_profiles").select("user_id, status, admission_date, created_at, profiles ( gender )").range(0, LIMIT),
      sb.from("enrollments").select("student_id, status, enrollment_date, programs ( code, name )").order("enrollment_date", { ascending: false }).range(0, LIMIT),
      sb.from("admission_records").select("student_user_id, gender, study_level, status").range(0, LIMIT),
    ])
    if (students.error || enrollments.error) return { ok: false, message: "Student data could not be loaded." }
    const rows = (students.data ?? []) as Row[]
    const live = rows.filter((r) => s(r.status) !== "archived")
    const admission = new Map(((admissions.data ?? []) as Row[]).map((a) => [s(a.student_user_id), a]))
    // Current program = latest enrollment per student.
    const latest = new Map<string, Row>()
    for (const e of (enrollments.data ?? []) as Row[]) if (!latest.has(s(e.student_id))) latest.set(s(e.student_id), e)

    const months = lastMonths(12)
    const created = new Map(months.map((m) => [m, 0]))
    for (const r of rows) {
      const m = monthOf(s(r.admission_date) || s(r.created_at))
      if (created.has(m)) created.set(m, (created.get(m) ?? 0) + 1)
    }
    return {
      ok: true,
      data: {
        total: live.length,
        byStatus: countBy(rows, (r) => titleCase(s(r.status))),
        byProgram: countBy(live, (r) => {
          const p = one(latest.get(s(r.user_id))?.programs)
          return p ? `${s(p.code)} · ${s(p.name)}` : "No program"
        }),
        byGender: countBy(live, (r) => titleCase(s(admission.get(s(r.user_id))?.gender) || s(one(r.profiles)?.gender))),
        byLevel: countBy(live, (r) => titleCase(s(admission.get(s(r.user_id))?.study_level))),
        newByMonth: months.map((m) => ({ label: m, values: { count: created.get(m) ?? 0 } })),
        enrollmentStatus: countBy([...latest.values()], (e) => titleCase(s(e.status))),
      },
    }
  } catch {
    return { ok: false, message: "Student data could not be loaded." }
  }
}

/* --------------------------------- finance ------------------------------- */

export type FinanceReport = {
  billed: number
  collected: number
  outstanding: number
  overdue: number
  discounts: number
  collectionRate: number | null
  byMonth: Array<{ label: string; values: Record<string, number> }>
  methods: Array<{ key: string; label: string }>
  byMethod: Array<{ label: string; value: number }>
  byProgram: Array<{ label: string; billed: number; collected: number; outstanding: number }>
  byStatus: Array<{ label: string; value: number }>
  debtors: Array<{ studentNumber: string; name: string; program: string; balance: number; overdue: number }>
}

const METHOD_LABEL: Record<string, string> = {
  zaad: "Zaad",
  evc_plus: "EVC Plus",
  sahal: "Sahal",
  cash: "Cash",
  bank_transfer: "Bank transfer",
}

export function buildFinanceReport(invoices: Row[], payments: Row[], today: string, months = lastMonths(12)): FinanceReport {
  const live = invoices.filter((i) => !["draft", "cancelled"].includes(s(i.status)))
  let billed = 0
  let outstanding = 0
  let overdue = 0
  let discounts = 0
  const programs = new Map<string, FinanceReport["byProgram"][number]>()
  const debtors = new Map<string, FinanceReport["debtors"][number]>()
  for (const inv of live) {
    const balance = n(inv.balance)
    const isOverdue = balance > 0 && s(inv.due_date) !== "" && s(inv.due_date) < today
    billed += n(inv.amount)
    outstanding += balance
    discounts += n(inv.discount_amount)
    if (isOverdue) overdue += balance
    const prog = one(one(inv.fee_structures)?.programs)
    const label = prog ? s(prog.code) : "Other"
    const p = programs.get(label) ?? { label, billed: 0, collected: 0, outstanding: 0 }
    p.billed += n(inv.amount)
    p.collected += n(inv.amount_paid)
    p.outstanding += balance
    programs.set(label, p)
    if (balance > 0) {
      const sp = one(inv.student_profiles)
      const key = s(inv.student_id)
      const d = debtors.get(key) ?? {
        studentNumber: s(sp?.student_number),
        name: s(one(sp?.profiles)?.full_name) || "Student",
        program: label,
        balance: 0,
        overdue: 0,
      }
      d.balance += balance
      if (isOverdue) d.overdue += balance
      debtors.set(key, d)
    }
  }
  const ok = payments.filter((p) => s(p.status) === "successful")
  const collected = ok.reduce((t, p) => t + n(p.amount), 0)
  const methodKeys = [...new Set(ok.map((p) => s(p.payment_method)))].sort(
    (a, b) => Object.keys(METHOD_LABEL).indexOf(a) - Object.keys(METHOD_LABEL).indexOf(b),
  )
  const byMonth = months.map((m) => ({ label: m, values: Object.fromEntries(methodKeys.map((k) => [k, 0])) as Record<string, number> }))
  for (const p of ok) {
    const at = s(p.completed_at) || s(p.created_at)
    if (!at) continue
    const slot = byMonth.find((x) => x.label === monthOf(at))
    if (slot) slot.values[s(p.payment_method)] = r2((slot.values[s(p.payment_method)] ?? 0) + n(p.amount))
  }
  const statusLabel = (st: string) => titleCase(st === "unpaid" ? "unpaid" : st)
  return {
    billed: r2(billed),
    collected: r2(collected),
    outstanding: r2(outstanding),
    overdue: r2(overdue),
    discounts: r2(discounts),
    collectionRate: billed > 0 ? r1((collected / billed) * 100) : null,
    byMonth,
    methods: methodKeys.map((k) => ({ key: k, label: METHOD_LABEL[k] ?? titleCase(k) })),
    byMethod: methodKeys.map((k) => ({
      label: METHOD_LABEL[k] ?? titleCase(k),
      value: r2(ok.filter((p) => s(p.payment_method) === k).reduce((t, p) => t + n(p.amount), 0)),
    })),
    byProgram: [...programs.values()]
      .map((p) => ({ ...p, billed: r2(p.billed), collected: r2(p.collected), outstanding: r2(p.outstanding) }))
      .sort((a, b) => b.billed - a.billed),
    byStatus: countBy(live, (i) => statusLabel(s(i.status))),
    debtors: [...debtors.values()].map((d) => ({ ...d, balance: r2(d.balance), overdue: r2(d.overdue) })).sort((a, b) => b.balance - a.balance),
  }
}

export async function loadFinanceReport(deps: Deps = {}): Promise<Result<FinanceReport>> {
  const st = await start(deps)
  if (!st.ok) return st
  const sb = st.supabase
  try {
    await sb.rpc("refresh_overdue_invoices").then(() => undefined, () => undefined)
    const [inv, pay] = await Promise.all([
      sb
        .from("invoices")
        .select("student_id, amount, amount_paid, balance, discount_amount, due_date, status, fee_structures ( programs ( code ) ), student_profiles ( student_number, profiles ( full_name ) )")
        .range(0, LIMIT),
      sb.from("payments").select("amount, payment_method, status, completed_at, created_at").range(0, LIMIT),
    ])
    if (inv.error || pay.error) return { ok: false, message: "Finance data could not be loaded. Your role may not include Finance." }
    const today = new Intl.DateTimeFormat("en-CA", { timeZone: "Africa/Mogadishu" }).format(new Date())
    return { ok: true, data: buildFinanceReport((inv.data ?? []) as Row[], (pay.data ?? []) as Row[], today) }
  } catch {
    return { ok: false, message: "Finance data could not be loaded." }
  }
}

/* ------------------------------- exam results ---------------------------- */

export type ExamRow = {
  id: string
  title: string
  course: string
  type: string
  date: string
  status: string
  maxScore: number
  submitted: number
  published: number
  average: number | null
  passRate: number | null
  highest: number | null
  lowest: number | null
}

export type ResultsReport = {
  exams: ExamRow[]
  distribution: Array<{ label: string; value: number }>
  totalResults: number
  passRate: number | null
  average: number | null
}

export const SCORE_BANDS = ["0–49%", "50–59%", "60–69%", "70–79%", "80–100%"]

export function scoreBand(percent: number): string {
  if (percent < 50) return SCORE_BANDS[0]
  if (percent < 60) return SCORE_BANDS[1]
  if (percent < 70) return SCORE_BANDS[2]
  if (percent < 80) return SCORE_BANDS[3]
  return SCORE_BANDS[4]
}

export async function loadResultsReport(deps: Deps = {}): Promise<Result<ResultsReport>> {
  const st = await start(deps)
  if (!st.ok) return st
  const sb = st.supabase
  try {
    const [exams, results, attempts] = await Promise.all([
      sb.from("exams").select("id, title, exam_type, exam_date, status, max_score, course_offerings ( courses ( code, title ) )").range(0, LIMIT),
      sb.from("exam_results").select("exam_id, score, status").range(0, LIMIT),
      sb.from("exam_attempts").select("exam_id, status").range(0, LIMIT),
    ])
    if (exams.error || results.error) return { ok: false, message: "Exam results could not be loaded." }
    const allPercents: number[] = []
    const rows: ExamRow[] = ((exams.data ?? []) as Row[]).map((e) => {
      const max = n(e.max_score) || 100
      const scores = ((results.data ?? []) as Row[])
        .filter((r) => s(r.exam_id) === s(e.id) && r.score != null)
        .map((r) => (n(r.score) / max) * 100)
      allPercents.push(...scores)
      const course = one(one(e.course_offerings)?.courses)
      return {
        id: s(e.id),
        title: s(e.title),
        course: course ? `${s(course.code)} · ${s(course.title)}` : "—",
        type: titleCase(s(e.exam_type)),
        date: s(e.exam_date),
        status: titleCase(s(e.status)),
        maxScore: max,
        submitted: ((attempts.data ?? []) as Row[]).filter((a) => s(a.exam_id) === s(e.id) && s(a.status) !== "in_progress").length,
        published: ((results.data ?? []) as Row[]).filter((r) => s(r.exam_id) === s(e.id) && s(r.status) === "published").length,
        average: scores.length ? r1(scores.reduce((t, x) => t + x, 0) / scores.length) : null,
        passRate: scores.length ? r1((scores.filter((x) => x >= 50).length / scores.length) * 100) : null,
        highest: scores.length ? r1(Math.max(...scores)) : null,
        lowest: scores.length ? r1(Math.min(...scores)) : null,
      }
    })
    return {
      ok: true,
      data: {
        exams: rows.sort((a, b) => b.date.localeCompare(a.date)),
        distribution: SCORE_BANDS.map((b) => ({ label: b, value: allPercents.filter((p) => scoreBand(p) === b).length })),
        totalResults: allPercents.length,
        passRate: allPercents.length ? r1((allPercents.filter((p) => p >= 50).length / allPercents.length) * 100) : null,
        average: allPercents.length ? r1(allPercents.reduce((t, x) => t + x, 0) / allPercents.length) : null,
      },
    }
  } catch {
    return { ok: false, message: "Exam results could not be loaded." }
  }
}

/* ------------------------------- attendance ------------------------------ */

export type AttendanceReport = {
  courses: Array<{ id: string; label: string; instructor: string; students: number; sessions: number; average: number | null; below: number }>
  lowStudents: Array<{ name: string; studentNumber: string; course: string; percent: number; absent: number }>
  average: number | null
}

export async function loadAttendanceReport(deps: Deps = {}): Promise<Result<AttendanceReport>> {
  const st = await start(deps)
  if (!st.ok) return st
  const sb = st.supabase
  try {
    const { data, error } = await sb.rpc("admin_attendance_overview")
    if (error) return { ok: false, message: "Attendance could not be loaded." }
    const courses = ((data ?? []) as Row[]).map((r) => ({
      id: s(r.offering_id),
      label: `${s(r.course_code)} · ${s(r.course_title)}`,
      instructor: s(r.instructor_name) || "—",
      students: n(r.students),
      sessions: n(r.sessions_held),
      average: r.average_percent == null ? null : n(r.average_percent),
      below: n(r.below_threshold),
    }))
    const lowStudents: AttendanceReport["lowStudents"] = []
    for (const c of courses.filter((x) => x.below > 0)) {
      const sum = await sb.rpc("offering_attendance_summary", { p_offering_id: c.id })
      for (const r of (sum.data ?? []) as Row[]) {
        const pct = attendancePercent({ present: n(r.present), late: n(r.late), absent: n(r.absent) })
        if (pct !== null && pct < ATTENDANCE_THRESHOLD) {
          lowStudents.push({ name: s(r.full_name), studentNumber: s(r.student_number), course: c.label, percent: pct, absent: n(r.absent) })
        }
      }
    }
    const withAvg = courses.filter((c) => c.average !== null)
    return {
      ok: true,
      data: {
        courses,
        lowStudents: lowStudents.sort((a, b) => a.percent - b.percent),
        average: withAvg.length ? r1(withAvg.reduce((t, c) => t + (c.average ?? 0), 0) / withAvg.length) : null,
      },
    }
  } catch {
    return { ok: false, message: "Attendance could not be loaded." }
  }
}

/* ---------------------------- instructors & courses ---------------------- */

export type TeachingReport = {
  instructors: Array<{ name: string; number: string; department: string; status: string; courses: number; students: number; exams: number }>
  courses: Array<{ label: string; instructor: string; semester: string; status: string; students: number; lessons: number }>
}

export async function loadTeachingReport(deps: Deps = {}): Promise<Result<TeachingReport>> {
  const st = await start(deps)
  if (!st.ok) return st
  const sb = st.supabase
  try {
    const [instructors, offerings, ces, exams, modules] = await Promise.all([
      sb.from("instructor_profiles").select("user_id, instructor_number, status, departments ( name ), profiles ( full_name )").range(0, LIMIT),
      sb.from("course_offerings").select("id, course_id, instructor_id, status, courses ( code, title ), semesters ( name, academic_years ( name ) )").range(0, LIMIT),
      sb.from("course_enrollments").select("course_offering_id, status").in("status", ["enrolled", "completed"]).range(0, LIMIT),
      sb.from("exams").select("course_offering_id").range(0, LIMIT),
      sb.from("course_modules").select("course_id, lessons ( is_published )").range(0, LIMIT),
    ])
    if (instructors.error || offerings.error) return { ok: false, message: "Teaching data could not be loaded." }
    const studentsIn = (id: string) => ((ces.data ?? []) as Row[]).filter((c) => s(c.course_offering_id) === id).length
    const offeringRows = (offerings.data ?? []) as Row[]
    const lessonsFor = (courseId: string) =>
      ((modules.data ?? []) as Row[])
        .filter((m) => s(m.course_id) === courseId)
        .reduce((t, m) => t + ((Array.isArray(m.lessons) ? m.lessons : []) as Row[]).filter((l) => l.is_published === true).length, 0)
    const names = new Map(((instructors.data ?? []) as Row[]).map((i) => [s(i.user_id), s(one(i.profiles)?.full_name)]))
    return {
      ok: true,
      data: {
        instructors: ((instructors.data ?? []) as Row[])
          .map((i) => {
            const mine = offeringRows.filter((o) => s(o.instructor_id) === s(i.user_id))
            return {
              name: s(one(i.profiles)?.full_name) || "Instructor",
              number: s(i.instructor_number),
              department: s(one(i.departments)?.name) || "—",
              status: titleCase(s(i.status)),
              courses: mine.length,
              students: mine.reduce((t, o) => t + studentsIn(s(o.id)), 0),
              exams: ((exams.data ?? []) as Row[]).filter((e) => mine.some((o) => s(o.id) === s(e.course_offering_id))).length,
            }
          })
          .sort((a, b) => b.students - a.students),
        courses: offeringRows
          .map((o) => {
            const c = one(o.courses)
            const sem = one(o.semesters)
            return {
              label: `${s(c?.code)} · ${s(c?.title)}`,
              instructor: names.get(s(o.instructor_id)) || "—",
              semester: [s(one(sem?.academic_years)?.name), s(sem?.name)].filter(Boolean).join(" — ") || "—",
              status: titleCase(s(o.status)),
              students: studentsIn(s(o.id)),
              lessons: lessonsFor(s(o.course_id)),
            }
          })
          .sort((a, b) => b.students - a.students),
      },
    }
  } catch {
    return { ok: false, message: "Teaching data could not be loaded." }
  }
}

/* -------------------------------- admissions ----------------------------- */

export type AdmissionsReport = {
  total: number
  byMonth: Array<{ label: string; values: Record<string, number> }>
  byProgram: Array<{ label: string; value: number }>
  byStatus: Array<{ label: string; value: number }>
  byType: Array<{ label: string; value: number }>
}

export async function loadAdmissionsReport(deps: Deps = {}): Promise<Result<AdmissionsReport>> {
  const st = await start(deps)
  if (!st.ok) return st
  try {
    const { data, error } = await st.supabase
      .from("admission_records")
      .select("status, admission_type, admission_date, created_at, programs ( code, name )")
      .range(0, LIMIT)
    if (error) return { ok: false, message: "Admissions could not be loaded." }
    const rows = (data ?? []) as Row[]
    const months = lastMonths(12)
    const counts = new Map(months.map((m) => [m, 0]))
    for (const r of rows) {
      const m = monthOf(s(r.admission_date) || s(r.created_at))
      if (counts.has(m)) counts.set(m, (counts.get(m) ?? 0) + 1)
    }
    return {
      ok: true,
      data: {
        total: rows.length,
        byMonth: months.map((m) => ({ label: m, values: { count: counts.get(m) ?? 0 } })),
        byProgram: countBy(rows, (r) => {
          const p = one(r.programs)
          return p ? `${s(p.code)} · ${s(p.name)}` : "Not chosen yet"
        }),
        byStatus: countBy(rows, (r) => titleCase(s(r.status))),
        byType: countBy(rows, (r) => titleCase(s(r.admission_type) || "new")),
      },
    }
  } catch {
    return { ok: false, message: "Admissions could not be loaded." }
  }
}
