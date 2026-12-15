/**
 * Program curriculum helpers shared by server reads and client views (no server imports).
 *
 * courses = master course records. program_courses = the program-specific assignment,
 * carrying the curriculum semester (1..N, program-relative) and a per-program type.
 */

export type CurriculumCourseType = "core" | "elective" | "practical"

export const CURRICULUM_COURSE_TYPES: Array<{ value: CurriculumCourseType; label: string }> = [
  { value: "core", label: "Core" },
  { value: "elective", label: "Elective" },
  { value: "practical", label: "Practical" },
]

export const MAX_CURRICULUM_SEMESTERS = 12

export type CurriculumProgramSummary = {
  id: string
  code: string
  name: string
  /** programs.program_type: bachelor | diploma | short_course */
  programType: string
  /** Display label: Bachelor Degree | Diploma | Short Course */
  programTypeLabel: string
  status: "active" | "inactive" | "archived"
  duration: string | null
  semesterCount: number | null
  departmentId: string | null
  departmentName: string | null
  facultyId: string | null
  facultyName: string | null
  courseCount: number
  totalCredits: number
}

export type CurriculumItem = {
  /** program_courses.id */
  id: string
  courseId: string
  code: string
  title: string
  credits: number | null
  /** courses.status */
  courseStatus: "active" | "inactive" | "archived"
  /** Effective type: program_courses.course_type, else courses.course_type, else core. */
  courseType: CurriculumCourseType
  /** program_courses.course_type as stored (null = inherited from the master course). */
  programCourseType: CurriculumCourseType | null
  semesterNumber: number | null
  isRequired: boolean
  sortOrder: number
  instructorName: string | null
}

export type CurriculumSemester = {
  number: number
  label: string
  items: CurriculumItem[]
  courseCount: number
  credits: number
  practicalCount: number
}

/** Same naming as Academic Management → Semesters ("Semester 1", "Semester 2", …). */
export function semesterLabel(n: number): string {
  return `Semester ${n}`
}

export function programTypeLabel(dbType: string): string {
  switch (dbType) {
    case "bachelor":
      return "Bachelor Degree"
    case "diploma":
      return "Diploma"
    case "short_course":
      return "Short Course"
    default:
      return dbType || "Program"
  }
}

export function parseCurriculumCourseType(raw: unknown): CurriculumCourseType | null {
  const v = String(raw ?? "").trim().toLowerCase()
  return v === "core" || v === "elective" || v === "practical" ? v : null
}

export function courseTypeLabel(type: CurriculumCourseType): string {
  return CURRICULUM_COURSE_TYPES.find((t) => t.value === type)?.label ?? "Core"
}

/** Semester number from a form value; null for empty, undefined when invalid. */
export function parseSemesterNumber(raw: string): number | null | undefined {
  const t = raw.trim()
  if (!t) return null
  const n = Number(t)
  if (!Number.isInteger(n) || n < 1 || n > MAX_CURRICULUM_SEMESTERS) return undefined
  return n
}

export function sumCredits(items: Array<{ credits: number | null }>): number {
  const total = items.reduce((acc, item) => acc + (item.credits ?? 0), 0)
  return Math.round(total * 100) / 100
}

/**
 * Groups curriculum items into semesters 1..N. N is the program's semester count, widened
 * to fit any course placed beyond it. Items without a semester are returned separately.
 */
export function groupCurriculumBySemester(
  items: CurriculumItem[],
  semesterCount: number | null,
): { semesters: CurriculumSemester[]; unplaced: CurriculumItem[] } {
  const highest = items.reduce((max, item) => Math.max(max, item.semesterNumber ?? 0), 0)
  const count = Math.min(MAX_CURRICULUM_SEMESTERS, Math.max(semesterCount ?? 0, highest))
  const byOrder = (a: CurriculumItem, b: CurriculumItem) =>
    a.sortOrder - b.sortOrder || a.code.localeCompare(b.code)

  const semesters: CurriculumSemester[] = []
  for (let n = 1; n <= count; n += 1) {
    const semItems = items.filter((item) => item.semesterNumber === n).sort(byOrder)
    semesters.push({
      number: n,
      label: semesterLabel(n),
      items: semItems,
      courseCount: semItems.length,
      credits: sumCredits(semItems),
      practicalCount: semItems.filter((item) => item.courseType === "practical").length,
    })
  }
  const unplaced = items.filter((item) => item.semesterNumber == null).sort(byOrder)
  return { semesters, unplaced }
}

export type ProgramFilters = {
  query: string
  facultyId: string
  departmentId: string
  programType: string
  status: string
}

export const EMPTY_PROGRAM_FILTERS: ProgramFilters = {
  query: "",
  facultyId: "",
  departmentId: "",
  programType: "",
  status: "",
}

export function filterCurriculumPrograms(
  programs: CurriculumProgramSummary[],
  filters: ProgramFilters,
): CurriculumProgramSummary[] {
  const q = filters.query.trim().toLowerCase()
  return programs.filter((p) => {
    if (filters.facultyId && p.facultyId !== filters.facultyId) return false
    if (filters.departmentId && p.departmentId !== filters.departmentId) return false
    if (filters.programType && p.programType !== filters.programType) return false
    if (filters.status && p.status !== filters.status) return false
    if (!q) return true
    return [p.name, p.code, p.facultyName ?? "", p.departmentName ?? ""]
      .join(" ")
      .toLowerCase()
      .includes(q)
  })
}

/** One academic-year occurrence of a curriculum semester (a public.semesters row). */
export type CalendarSemester = {
  id: string
  name: string
  semesterNumber: number
  academicYearId: string
  academicYearName: string
  startDate: string | null
  endDate: string | null
  status: string
  /** Active students of this program enrolled in this semester. */
  students: number
}

/** "1 Sep 2026 – 31 Jan 2027", or "" when dates are missing. */
export function formatSemesterDates(start: string | null, end: string | null): string {
  const fmt = (iso: string | null) => {
    if (!iso) return ""
    const d = new Date(`${iso}T00:00:00Z`)
    return Number.isNaN(d.getTime())
      ? ""
      : d.toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" })
  }
  const a = fmt(start)
  const b = fmt(end)
  return a && b ? `${a} – ${b}` : a || b
}
