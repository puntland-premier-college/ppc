/**
 * Server-only program curriculum reads (session client + RLS).
 * Call only after the admin courses section guard. Never import from Client Components.
 */

import {
  parseCurriculumCourseType,
  programTypeLabel,
  sumCredits,
  type CalendarSemester,
  type CurriculumItem,
  type CurriculumProgramSummary,
} from "@/lib/admin/curriculum-shared"
import { createClient } from "@/lib/supabase/server"

type Row = Record<string, unknown>

function one<T = Row>(value: unknown): T | null {
  if (!value) return null
  return (Array.isArray(value) ? (value[0] ?? null) : value) as T | null
}

function num(value: unknown): number | null {
  if (value == null || value === "") return null
  const n = Number(value)
  return Number.isFinite(n) ? n : null
}

function status(value: unknown): "active" | "inactive" | "archived" {
  const v = String(value ?? "")
  return v === "active" || v === "archived" ? v : "inactive"
}

const PROGRAM_SELECT = `
  id, code, name, program_type, status, duration, semester_count, department_id,
  departments ( id, name, faculty_id, faculties ( id, name ) )
`

function mapProgram(row: Row): Omit<CurriculumProgramSummary, "courseCount" | "totalCredits"> {
  const dept = one(row.departments)
  const faculty = dept ? one(dept.faculties) : null
  return {
    id: String(row.id),
    code: String(row.code),
    name: String(row.name),
    programType: String(row.program_type ?? ""),
    programTypeLabel: programTypeLabel(String(row.program_type ?? "")),
    status: status(row.status),
    duration: row.duration == null ? null : String(row.duration),
    semesterCount: num(row.semester_count),
    departmentId: dept ? String(dept.id) : null,
    departmentName: dept ? String(dept.name) : null,
    facultyId: faculty ? String(faculty.id) : null,
    facultyName: faculty ? String(faculty.name) : null,
  }
}

export type CurriculumProgramsResult =
  | {
      ok: true
      programs: CurriculumProgramSummary[]
      totals: { programs: number; courses: number; credits: number }
      faculties: Array<{ id: string; name: string }>
      departments: Array<{ id: string; name: string; facultyId: string }>
    }
  | { ok: false; message: string }

/** Programs with faculty / department and curriculum totals for the Courses landing page. */
export async function listCurriculumPrograms(): Promise<CurriculumProgramsResult> {
  try {
    const supabase = await createClient()
    const [programsRes, linksRes, coursesRes, facultiesRes, departmentsRes] = await Promise.all([
      supabase.from("programs").select(PROGRAM_SELECT).order("name", { ascending: true }),
      supabase.from("program_courses").select("program_id, course_id, courses ( credits )"),
      supabase.from("courses").select("id", { count: "exact", head: true }),
      supabase.from("faculties").select("id, name").order("name", { ascending: true }),
      supabase.from("departments").select("id, name, faculty_id").order("name", { ascending: true }),
    ])
    if (programsRes.error || linksRes.error) {
      return { ok: false, message: "Academic programs could not be loaded." }
    }

    const byProgram = new Map<string, Array<{ credits: number | null }>>()
    for (const link of (linksRes.data ?? []) as Row[]) {
      const pid = String(link.program_id)
      const list = byProgram.get(pid) ?? []
      list.push({ credits: num(one(link.courses)?.credits) })
      byProgram.set(pid, list)
    }

    const programs: CurriculumProgramSummary[] = ((programsRes.data ?? []) as Row[]).map((row) => {
      const base = mapProgram(row)
      const links = byProgram.get(base.id) ?? []
      return { ...base, courseCount: links.length, totalCredits: sumCredits(links) }
    })

    return {
      ok: true,
      programs,
      totals: {
        programs: programs.length,
        courses: coursesRes.count ?? 0,
        credits: sumCredits(programs.map((p) => ({ credits: p.totalCredits }))),
      },
      faculties: ((facultiesRes.data ?? []) as Row[]).map((f) => ({ id: String(f.id), name: String(f.name) })),
      departments: ((departmentsRes.data ?? []) as Row[]).map((d) => ({
        id: String(d.id),
        name: String(d.name),
        facultyId: String(d.faculty_id),
      })),
    }
  } catch {
    return { ok: false, message: "Academic programs could not be loaded." }
  }
}

export type ProgramCurriculumResult =
  | {
      ok: true
      program: CurriculumProgramSummary
      items: CurriculumItem[]
      /** Active master courses not yet in this program (for "Add existing course"). */
      catalog: Array<{ id: string; code: string; title: string; credits: number | null }>
      /** Academic Management semesters (all academic years), with this program's student counts. */
      calendar: CalendarSemester[]
    }
  | { ok: false; notFound: true }
  | { ok: false; message: string }

const OFFERING_RANK: Record<string, number> = { active: 0, planned: 1, completed: 2 }

/** One program's curriculum: placement, types, credits and the teaching instructor per course. */
export async function getProgramCurriculum(programCode: string): Promise<ProgramCurriculumResult> {
  const code = programCode.trim().toUpperCase()
  if (!code) return { ok: false, notFound: true }

  try {
    const supabase = await createClient()
    const { data: programRow, error: programError } = await supabase
      .from("programs")
      .select(PROGRAM_SELECT)
      .eq("code", code)
      .maybeSingle()
    if (programError) return { ok: false, message: "The program could not be loaded." }
    if (!programRow) return { ok: false, notFound: true }
    const base = mapProgram(programRow as Row)

    const [linksRes, offeringsRes, catalogRes, semestersRes, enrollmentsRes] = await Promise.all([
      supabase
        .from("program_courses")
        .select(
          "id, course_id, is_required, sort_order, semester_number, course_type, courses!inner ( id, code, title, credits, status, course_type )",
        )
        .eq("program_id", base.id)
        .order("sort_order", { ascending: true }),
      supabase
        .from("course_offerings")
        .select("course_id, status, instructor_profiles ( profiles ( full_name ) )")
        .eq("program_id", base.id),
      supabase
        .from("courses")
        .select("id, code, title, credits")
        .eq("status", "active")
        .order("code", { ascending: true }),
      supabase
        .from("semesters")
        .select("id, name, semester_number, status, start_date, end_date, academic_year_id, academic_years ( id, name, start_date )")
        .order("semester_number", { ascending: true }),
      supabase.from("enrollments").select("semester_id").eq("program_id", base.id).eq("status", "active"),
    ])
    if (linksRes.error) return { ok: false, message: "The curriculum could not be loaded." }

    const instructorByCourse = new Map<string, { name: string; rank: number }>()
    for (const offering of (offeringsRes.data ?? []) as Row[]) {
      const name = String(one(one(offering.instructor_profiles)?.profiles)?.full_name ?? "").trim()
      if (!name) continue
      const rank = OFFERING_RANK[String(offering.status)] ?? 9
      const current = instructorByCourse.get(String(offering.course_id))
      if (!current || rank < current.rank) instructorByCourse.set(String(offering.course_id), { name, rank })
    }

    const items: CurriculumItem[] = ((linksRes.data ?? []) as Row[]).map((link) => {
      const course = one(link.courses) ?? {}
      const programCourseType = parseCurriculumCourseType(link.course_type)
      const semester = num(link.semester_number)
      return {
        id: String(link.id),
        courseId: String(link.course_id),
        code: String(course.code ?? ""),
        title: String(course.title ?? ""),
        credits: num(course.credits),
        courseStatus: status(course.status),
        courseType: programCourseType ?? parseCurriculumCourseType(course.course_type) ?? "core",
        programCourseType,
        semesterNumber: semester,
        isRequired: Boolean(link.is_required),
        sortOrder: Number(link.sort_order ?? 0),
        instructorName: instructorByCourse.get(String(link.course_id))?.name ?? null,
      }
    })

    const assigned = new Set(items.map((item) => item.courseId))
    const catalog = ((catalogRes.data ?? []) as Row[])
      .filter((c) => !assigned.has(String(c.id)))
      .map((c) => ({ id: String(c.id), code: String(c.code), title: String(c.title), credits: num(c.credits) }))

    const studentsBySemester = new Map<string, number>()
    for (const e of (enrollmentsRes.data ?? []) as Row[]) {
      const sid = String(e.semester_id ?? "")
      if (sid) studentsBySemester.set(sid, (studentsBySemester.get(sid) ?? 0) + 1)
    }
    const calendar: CalendarSemester[] = ((semestersRes.data ?? []) as Row[])
      .map((s) => {
        const year = one(s.academic_years)
        return {
          id: String(s.id),
          name: String(s.name ?? ""),
          semesterNumber: Number(s.semester_number ?? 0),
          academicYearId: String(s.academic_year_id ?? ""),
          academicYearName: year ? String(year.name ?? "") : "",
          startDate: s.start_date ? String(s.start_date) : null,
          endDate: s.end_date ? String(s.end_date) : null,
          status: String(s.status ?? ""),
          students: studentsBySemester.get(String(s.id)) ?? 0,
        }
      })
      .sort((a, b) => a.semesterNumber - b.semesterNumber || a.academicYearName.localeCompare(b.academicYearName))

    return {
      ok: true,
      program: { ...base, courseCount: items.length, totalCredits: sumCredits(items) },
      items,
      catalog,
      calendar,
    }
  } catch {
    return { ok: false, message: "The curriculum could not be loaded." }
  }
}
