/**
 * Full report for one student: identity, programs, courses, attendance, exam
 * results, assignments, finance and certificates on one page. Gated by the
 * "reports" permission; every read uses the admin session (RLS).
 */

import type { SupabaseClient } from "@supabase/supabase-js"

import { getAdminStudentByNumber } from "@/lib/admin/identity"
import { getAdminStudentProfile, type StudentFullProfile } from "@/lib/admin/student-profile"
import { attendancePercent, type AttendanceCounts } from "@/lib/attendance/shared"
import { listCertificates } from "@/lib/certificates/certificates"
import type { CertificateRecord } from "@/lib/certificates/shared"
import { getStudentStatement, type StudentStatement } from "@/lib/finance/statement"
import { authorizeAdminCaller, type SessionLoader } from "@/lib/provisioning/authorize"
import { createClient } from "@/lib/supabase/server"
import type { Student } from "@/types"

type Row = Record<string, unknown>
type Deps = { loadSession?: SessionLoader; createSessionClient?: () => Promise<SupabaseClient> }

const s = (v: unknown) => (typeof v === "string" ? v : v == null ? "" : String(v))
const n = (v: unknown) => {
  const x = typeof v === "number" ? v : Number.parseFloat(String(v ?? "0"))
  return Number.isFinite(x) ? x : 0
}
const one = (v: unknown): Row | null => (Array.isArray(v) ? ((v[0] as Row) ?? null) : ((v as Row) ?? null))
const r1 = (x: number) => Math.round(x * 10) / 10

export type StudentReport = {
  student: Student
  profile: StudentFullProfile | null
  courses: Array<{ offeringId: string; code: string; title: string; semester: string; status: string }>
  attendance: Array<AttendanceCounts & { code: string; title: string }>
  exams: Array<{ course: string; title: string; date: string; score: number | null; maxScore: number; percent: number | null; grade: string; status: string }>
  assignments: Array<{ course: string; title: string; submittedAt: string; score: number | null; maxScore: number; status: string }>
  statement: StudentStatement | null
  certificates: CertificateRecord[]
  summary: {
    attendance: number | null
    examAverage: number | null
    balance: number | null
    courses: number
  }
}

export type StudentReportResult =
  | { ok: true; report: StudentReport }
  | { ok: false; notFound?: boolean; message: string }

export async function loadStudentReport(studentNumber: string, deps: Deps = {}): Promise<StudentReportResult> {
  const authz = await authorizeAdminCaller(deps.loadSession, { section: "reports", level: "view" })
  if (!authz.ok) return { ok: false, message: authz.message }
  const number = studentNumber.trim()
  if (!number) return { ok: false, notFound: true, message: "Student not found." }

  try {
    const [identity, profileRes] = await Promise.all([getAdminStudentByNumber(number), getAdminStudentProfile(number)])
    if (!identity.ok) {
      return "notFound" in identity && identity.notFound
        ? { ok: false, notFound: true, message: "Student not found." }
        : { ok: false, message: "message" in identity ? identity.message : "Student not found." }
    }
    const profile = profileRes.ok ? profileRes.profile : null
    const supabase = await (deps.createSessionClient ?? createClient)()
    const { data: sp } = await supabase.from("student_profiles").select("user_id").eq("student_number", number).maybeSingle()
    const userId = s((sp as Row | null)?.user_id)
    if (!userId) return { ok: false, notFound: true, message: "Student not found." }

    const [ces, results, attempts, subs, statementRes, certs] = await Promise.all([
      supabase
        .from("course_enrollments")
        .select("status, course_offering_id, enrollments!inner ( student_id ), course_offerings ( id, courses ( code, title ), semesters ( name, academic_years ( name ) ) )")
        .eq("enrollments.student_id", userId),
      supabase
        .from("exam_results")
        .select("score, grade, status, exams ( id, title, exam_date, max_score, course_offerings ( courses ( code ) ) )")
        .eq("student_id", userId),
      supabase
        .from("exam_attempts")
        .select("final_score, status, submitted_at, exams ( id, title, exam_date, max_score, course_offerings ( courses ( code ) ) )")
        .eq("student_id", userId),
      supabase
        .from("submissions")
        .select("score, status, submitted_at, assignments ( title, max_score, course_offerings ( courses ( code ) ) )")
        .eq("student_id", userId)
        .order("submitted_at", { ascending: false }),
      getStudentStatement(userId),
      listCertificates({ studentUserId: userId }),
    ])

    const courses = ((ces.data ?? []) as Row[]).map((r) => {
      const o = one(r.course_offerings)
      const c = one(o?.courses)
      const sem = one(o?.semesters)
      return {
        offeringId: s(r.course_offering_id),
        code: s(c?.code),
        title: s(c?.title),
        semester: [s(one(sem?.academic_years)?.name), s(sem?.name)].filter(Boolean).join(" — ") || "—",
        status: s(r.status),
      }
    })

    const attendance: StudentReport["attendance"] = []
    for (const c of courses) {
      const sum = await supabase.rpc("offering_attendance_summary", { p_offering_id: c.offeringId })
      const mine = ((sum.data ?? []) as Row[]).find((r) => s(r.student_id) === userId)
      if (!mine) continue
      const counts = {
        held: n(mine.held),
        present: n(mine.present),
        late: n(mine.late),
        absent: n(mine.absent),
        excused: n(mine.excused),
        unmarked: n(mine.unmarked),
      }
      attendance.push({ code: c.code, title: c.title, ...counts, percent: attendancePercent(counts) })
    }

    // Published/final results first; attempts without a result row fill the gaps.
    const seen = new Set<string>()
    const exams: StudentReport["exams"] = []
    for (const r of (results.data ?? []) as Row[]) {
      const e = one(r.exams)
      if (!e) continue
      seen.add(s(e.id))
      const max = n(e.max_score) || 100
      const score = r.score == null ? null : n(r.score)
      exams.push({
        course: s(one(one(e.course_offerings)?.courses)?.code),
        title: s(e.title),
        date: s(e.exam_date),
        score,
        maxScore: max,
        percent: score == null ? null : r1((score / max) * 100),
        grade: s(r.grade),
        status: s(r.status) === "published" ? "Published" : "Not published",
      })
    }
    for (const a of (attempts.data ?? []) as Row[]) {
      const e = one(a.exams)
      if (!e || seen.has(s(e.id))) continue
      const max = n(e.max_score) || 100
      const score = a.final_score == null ? null : n(a.final_score)
      exams.push({
        course: s(one(one(e.course_offerings)?.courses)?.code),
        title: s(e.title),
        date: s(e.exam_date),
        score,
        maxScore: max,
        percent: score == null ? null : r1((score / max) * 100),
        grade: "",
        status: s(a.status) === "in_progress" ? "In progress" : "Marking",
      })
    }
    exams.sort((x, y) => y.date.localeCompare(x.date))

    const assignments = ((subs.data ?? []) as Row[]).map((r) => {
      const a = one(r.assignments)
      return {
        course: s(one(one(a?.course_offerings)?.courses)?.code),
        title: s(a?.title),
        submittedAt: s(r.submitted_at),
        score: r.score == null ? null : n(r.score),
        maxScore: n(a?.max_score) || 100,
        status: s(r.status),
      }
    })

    const statement = statementRes.ok ? statementRes.statement : null
    const graded = exams.filter((e) => e.percent !== null)
    const attCounts = attendance.reduce(
      (t, a) => ({ present: t.present + a.present, late: t.late + a.late, absent: t.absent + a.absent }),
      { present: 0, late: 0, absent: 0 },
    )
    return {
      ok: true,
      report: {
        student: identity.student,
        profile,
        courses,
        attendance,
        exams,
        assignments,
        statement,
        certificates: certs.ok ? certs.certificates : [],
        summary: {
          attendance: attendancePercent(attCounts),
          examAverage: graded.length ? r1(graded.reduce((t, e) => t + (e.percent ?? 0), 0) / graded.length) : null,
          balance: statement ? statement.totals.balance : null,
          courses: courses.length,
        },
      },
    }
  } catch {
    return { ok: false, message: "The student report could not be loaded." }
  }
}

/** Students to pick from on the student report search page. */
export async function listStudentsForReport(
  deps: Deps = {},
): Promise<{ ok: true; students: Array<{ number: string; name: string; email: string; status: string; program: string }> } | { ok: false; message: string }> {
  const authz = await authorizeAdminCaller(deps.loadSession, { section: "reports", level: "view" })
  if (!authz.ok) return { ok: false, message: authz.message }
  try {
    const supabase = await (deps.createSessionClient ?? createClient)()
    const [students, enrollments] = await Promise.all([
      supabase.from("student_profiles").select("user_id, student_number, status, profiles ( full_name, email )").range(0, 10000),
      supabase.from("enrollments").select("student_id, enrollment_date, programs ( code )").order("enrollment_date", { ascending: false }).range(0, 20000),
    ])
    if (students.error) return { ok: false, message: "Students could not be loaded." }
    const program = new Map<string, string>()
    for (const e of (enrollments.data ?? []) as Row[]) {
      if (!program.has(s(e.student_id))) program.set(s(e.student_id), s(one(e.programs)?.code))
    }
    return {
      ok: true,
      students: ((students.data ?? []) as Row[])
        .map((r) => ({
          number: s(r.student_number),
          name: s(one(r.profiles)?.full_name) || s(r.student_number),
          email: s(one(r.profiles)?.email),
          status: s(r.status),
          program: program.get(s(r.user_id)) || "—",
        }))
        .sort((a, b) => a.name.localeCompare(b.name)),
    }
  } catch {
    return { ok: false, message: "Students could not be loaded." }
  }
}
