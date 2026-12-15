/**
 * Server-only: what a semester contains, read from the curriculum (single source).
 *
 * A semester row (academic year + semester number) contains, for every programme, the
 * curriculum courses placed in that semester number. Offerings and course enrollments are
 * opened automatically once students of that programme are enrolled in the semester.
 */

import { parseCurriculumCourseType, type CurriculumCourseType } from "@/lib/admin/curriculum-shared"
import { createClient } from "@/lib/supabase/server"

type Row = Record<string, unknown>

function one<T = Row>(value: unknown): T | null {
  if (!value) return null
  return (Array.isArray(value) ? (value[0] ?? null) : value) as T | null
}

export type SemesterCourse = {
  courseId: string
  code: string
  title: string
  credits: number | null
  courseType: CurriculumCourseType
  /** Offering in this semester for this programme, if opened. */
  offering: { id: string; status: string; instructorName: string | null; enrolled: number } | null
}

export type SemesterStudent = {
  enrollmentId: string
  studentId: string
  name: string
  studentNumber: string
}

export type SemesterProgramGroup = {
  programId: string
  programCode: string
  programName: string
  students: number
  /** Active students of this programme enrolled in this semester. */
  studentList: SemesterStudent[]
  courses: SemesterCourse[]
  credits: number
}

export type SemesterOverview = {
  semesterNumber: number
  /** Every non-archived semester in calendar order (academic year start, then number). */
  semesterOptions: Array<{ id: string; label: string }>
  /** The semester right after this one in calendar order, if any. */
  suggestedNextSemesterId: string | null
  programs: SemesterProgramGroup[]
  totals: { courses: number; students: number; offerings: number; enrolled: number }
}

export async function getSemesterOverview(semesterId: string): Promise<SemesterOverview | null> {
  const id = semesterId.trim()
  if (!id) return null
  try {
    const supabase = await createClient()
    const { data: semester } = await supabase
      .from("semesters")
      .select("id, semester_number")
      .eq("id", id)
      .maybeSingle()
    if (!semester) return null
    const number = Number(semester.semester_number)

    const [linksRes, offeringsRes, enrollmentsRes, allSemestersRes] = await Promise.all([
      supabase
        .from("program_courses")
        .select(
          "program_id, course_id, course_type, sort_order, programs!inner ( id, code, name ), courses!inner ( id, code, title, credits, course_type, status )",
        )
        .eq("semester_number", number)
        .order("sort_order", { ascending: true }),
      supabase
        .from("course_offerings")
        .select("id, course_id, program_id, status, instructor_profiles ( profiles ( full_name ) ), course_enrollments ( id, status, enrollments ( status ) )")
        .eq("semester_id", id),
      supabase
        .from("enrollments")
        .select("id, program_id, student_id, programs ( id, code, name ), student_profiles ( student_number, profiles ( full_name ) )")
        .eq("semester_id", id)
        .eq("status", "active"),
      supabase
        .from("semesters")
        .select("id, name, semester_number, status, academic_years ( name, start_date )"),
    ])

    const students = new Map<string, number>()
    const studentLists = new Map<string, SemesterStudent[]>()
    const enrolledPrograms = new Map<string, { code: string; name: string }>()
    for (const e of (enrollmentsRes.data ?? []) as Row[]) {
      const pid = String(e.program_id ?? "")
      students.set(pid, (students.get(pid) ?? 0) + 1)
      const sp = one(e.student_profiles)
      const list = studentLists.get(pid) ?? []
      list.push({
        enrollmentId: String(e.id),
        studentId: String(e.student_id ?? ""),
        name: String(one(sp?.profiles)?.full_name ?? "").trim() || "Student",
        studentNumber: String(sp?.student_number ?? ""),
      })
      studentLists.set(pid, list)
      const program = one(e.programs)
      if (program) enrolledPrograms.set(pid, { code: String(program.code), name: String(program.name) })
    }
    for (const list of studentLists.values()) list.sort((a, b) => a.name.localeCompare(b.name))

    const offeringByKey = new Map<string, SemesterCourse["offering"]>()
    for (const o of (offeringsRes.data ?? []) as Row[]) {
      if (String(o.status) === "cancelled") continue
      const name = String(one(one(o.instructor_profiles)?.profiles)?.full_name ?? "").trim()
      // Count only students still studying: course enrollment "enrolled" under an active programme enrollment.
      const enrolled = Array.isArray(o.course_enrollments)
        ? (o.course_enrollments as Row[]).filter(
            (ce) => String(ce.status) === "enrolled" && String(one(ce.enrollments)?.status ?? "") === "active",
          ).length
        : 0
      offeringByKey.set(`${o.program_id}:${o.course_id}`, {
        id: String(o.id),
        status: String(o.status),
        instructorName: name || null,
        enrolled,
      })
    }

    const groups = new Map<string, SemesterProgramGroup>()
    for (const link of (linksRes.data ?? []) as Row[]) {
      const program = one(link.programs)
      const course = one(link.courses)
      if (!program || !course || String(course.status) === "archived") continue
      const pid = String(program.id)
      const group =
        groups.get(pid) ??
        ({
          programId: pid,
          programCode: String(program.code),
          programName: String(program.name),
          students: students.get(pid) ?? 0,
          studentList: studentLists.get(pid) ?? [],
          courses: [],
          credits: 0,
        } as SemesterProgramGroup)
      const credits = course.credits == null ? null : Number(course.credits)
      group.courses.push({
        courseId: String(course.id),
        code: String(course.code),
        title: String(course.title),
        credits,
        courseType: parseCurriculumCourseType(link.course_type) ?? parseCurriculumCourseType(course.course_type) ?? "core",
        offering: offeringByKey.get(`${pid}:${course.id}`) ?? null,
      })
      group.credits += credits ?? 0
      groups.set(pid, group)
    }

    // Programmes with students here but no curriculum courses in this semester still show up.
    for (const [pid, program] of enrolledPrograms) {
      if (groups.has(pid)) continue
      groups.set(pid, {
        programId: pid,
        programCode: program.code,
        programName: program.name,
        students: students.get(pid) ?? 0,
        studentList: studentLists.get(pid) ?? [],
        courses: [],
        credits: 0,
      })
    }

    const ordered = ((allSemestersRes.data ?? []) as Row[])
      .filter((s) => String(s.status) !== "archived")
      .map((s) => {
        const year = one(s.academic_years)
        return {
          id: String(s.id),
          label: `${String(year?.name ?? "")} · ${String(s.name ?? "")}`,
          start: String(year?.start_date ?? ""),
          number: Number(s.semester_number ?? 0),
        }
      })
      .sort((a, b) => a.start.localeCompare(b.start) || a.number - b.number)
    const index = ordered.findIndex((s) => s.id === id)
    const suggestedNextSemesterId = index >= 0 && index + 1 < ordered.length ? ordered[index + 1].id : null

    const programs = [...groups.values()].sort((a, b) => a.programName.localeCompare(b.programName))
    return {
      semesterNumber: number,
      semesterOptions: ordered.map(({ id: sid, label }) => ({ id: sid, label })),
      suggestedNextSemesterId,
      programs,
      totals: {
        courses: programs.reduce((n, g) => n + g.courses.length, 0),
        students: programs.reduce((n, g) => n + g.students, 0),
        offerings: programs.reduce((n, g) => n + g.courses.filter((c) => c.offering).length, 0),
        enrolled: programs.reduce(
          (n, g) => n + g.courses.reduce((m, c) => m + (c.offering?.enrolled ?? 0), 0),
          0,
        ),
      },
    }
  } catch {
    return null
  }
}
