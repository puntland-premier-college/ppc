/**
 * Server-only admin academic year / semester reads.
 * Call only after requirePortal("admin") / verified admin session.
 * Never import from Client Components.
 *
 * academic_years is GLOBAL (label + dates + upcoming/active/completed).
 * Semesters belong to a global year. Program is on course_offerings / enrollments.
 */

import { createClient } from "@/lib/supabase/server"
import {
  mapGlobalYearStatus,
  type GlobalAcademicYearStatus,
} from "@/lib/admin/global-academic-years"
import { formatCalendarDate } from "@/lib/timezone/somalia"

export type AcademicStatus = "Active" | "Draft" | "Archived"

export type AdminAcademicYear = {
  id: string
  /** @deprecated Global years are not program-scoped. Always empty string. */
  programId: string
  programCode: string
  programName: string
  name: string
  /** @deprecated Removed from schema; always 0. */
  yearNumber: number
  status: AcademicStatus
  calendarStatus: GlobalAcademicYearStatus
  startDate: string | null
  endDate: string | null
  startDateLabel: string
  endDateLabel: string
  semesterCount: number
}

export type AdminSemester = {
  id: string
  academicYearId: string
  academicYearName: string
  /** Display only — semesters are shared across programs. */
  programCode: string
  programName: string
  name: string
  semesterNumber: number
  /** ISO yyyy-mm-dd, or null when not set. */
  startDate: string | null
  endDate: string | null
  status: AcademicStatus
  offeringCount: number
  /** Curriculum courses (all programmes) placed in this semester number. */
  courseCount: number
  /** Active students enrolled in this semester. */
  studentCount: number
}

export type AcademicProgramOption = {
  id: string
  code: string
  name: string
}

export type AcademicYearOption = {
  id: string
  name: string
  programCode: string
  programName: string
  yearNumber: number
  /** ISO date (YYYY-MM-DD) when set on the global academic year. */
  startDate: string | null
  endDate: string | null
}

export function mapAcademicStatus(db: string): AcademicStatus {
  switch (db) {
    case "active":
      return "Active"
    case "archived":
    case "completed":
      return "Archived"
    case "inactive":
    case "upcoming":
      return "Draft"
    default:
      return "Draft"
  }
}

export function toDbAcademicStatus(
  ui: string,
): "active" | "inactive" | "archived" | null {
  const n = ui.trim().toLowerCase()
  if (n === "active") return "active"
  if (n === "archived") return "archived"
  if (n === "draft" || n === "inactive" || n === "pending") return "inactive"
  return null
}

export type AdminAcademicYearsLoadResult =
  | { ok: true; years: AdminAcademicYear[]; programs: AcademicProgramOption[] }
  | { ok: false; message: string }

export type AdminAcademicYearLoadResult =
  | {
      ok: true
      year: AdminAcademicYear
      semesters: AdminSemester[]
      programs: AcademicProgramOption[]
    }
  | { ok: false; notFound: true }
  | { ok: false; message: string }

export type AdminSemestersLoadResult =
  | {
      ok: true
      semesters: AdminSemester[]
      years: AcademicYearOption[]
    }
  | { ok: false; message: string }

export type AdminSemesterLoadResult =
  | {
      ok: true
      semester: AdminSemester
      years: AcademicYearOption[]
      semesters: AdminSemester[]
    }
  | { ok: false; notFound: true }
  | { ok: false; message: string }

async function loadPrograms(
  supabase: Awaited<ReturnType<typeof createClient>>,
): Promise<AcademicProgramOption[]> {
  const { data, error } = await supabase
    .from("programs")
    .select("id, code, name")
    .order("code", { ascending: true })
  if (error || !data) return []
  return data.map((p) => ({
    id: p.id as string,
    code: p.code as string,
    name: p.name as string,
  }))
}

async function loadSemesterCountsByYear(
  supabase: Awaited<ReturnType<typeof createClient>>,
): Promise<Map<string, number>> {
  const counts = new Map<string, number>()
  const { data, error } = await supabase
    .from("semesters")
    .select("academic_year_id")
  if (error || !data) return counts
  for (const row of data) {
    const yearId = row.academic_year_id as string
    counts.set(yearId, (counts.get(yearId) ?? 0) + 1)
  }
  return counts
}

/** Curriculum course counts per semester number and active student counts per semester. */
async function loadSemesterCurriculumCounts(
  supabase: Awaited<ReturnType<typeof createClient>>,
): Promise<{ coursesByNumber: Map<number, number>; studentsBySemester: Map<string, number> }> {
  const coursesByNumber = new Map<number, number>()
  const studentsBySemester = new Map<string, number>()
  const [links, enrollments] = await Promise.all([
    supabase.from("program_courses").select("semester_number").not("semester_number", "is", null),
    supabase.from("enrollments").select("semester_id").eq("status", "active"),
  ])
  for (const row of links.data ?? []) {
    const n = Number((row as { semester_number?: number }).semester_number)
    if (n) coursesByNumber.set(n, (coursesByNumber.get(n) ?? 0) + 1)
  }
  for (const row of enrollments.data ?? []) {
    const sid = String((row as { semester_id?: string }).semester_id ?? "")
    if (sid) studentsBySemester.set(sid, (studentsBySemester.get(sid) ?? 0) + 1)
  }
  return { coursesByNumber, studentsBySemester }
}

async function loadOfferingCountsBySemester(
  supabase: Awaited<ReturnType<typeof createClient>>,
): Promise<Map<string, number>> {
  const counts = new Map<string, number>()
  const { data, error } = await supabase
    .from("course_offerings")
    .select("semester_id")
  if (error || !data) return counts
  for (const row of data) {
    const semesterId = row.semester_id as string
    counts.set(semesterId, (counts.get(semesterId) ?? 0) + 1)
  }
  return counts
}

function mapYearRow(
  row: Record<string, unknown>,
  semesterCount: number,
): AdminAcademicYear {
  const startDate = row.start_date ? String(row.start_date).slice(0, 10) : null
  const endDate = row.end_date ? String(row.end_date).slice(0, 10) : null
  const dbStatus = String(row.status ?? "")
  return {
    id: String(row.id ?? ""),
    programId: "",
    programCode: "—",
    programName: "All programs",
    name: String(row.name ?? ""),
    yearNumber: 0,
    status: mapAcademicStatus(dbStatus),
    calendarStatus: mapGlobalYearStatus(dbStatus),
    startDate,
    endDate,
    startDateLabel: startDate ? formatCalendarDate(startDate) : "Not set",
    endDateLabel: endDate ? formatCalendarDate(endDate) : "Not set",
    semesterCount,
  }
}

export async function listAdminAcademicYears(): Promise<AdminAcademicYearsLoadResult> {
  try {
    const supabase = await createClient()
    const { data, error } = await supabase
      .from("academic_years")
      .select("id, name, start_date, end_date, status")
      .order("name", { ascending: false })

    if (error) {
      return {
        ok: false,
        message:
          "Academic years could not be loaded. Confirm you are signed in as an admin.",
      }
    }

    const [programs, semesterCounts] = await Promise.all([
      loadPrograms(supabase),
      loadSemesterCountsByYear(supabase),
    ])

    const years = (data ?? []).map((row) =>
      mapYearRow(row as Record<string, unknown>, semesterCounts.get(String(row.id)) ?? 0),
    )

    return { ok: true, years, programs }
  } catch {
    return { ok: false, message: "Academic years could not be loaded." }
  }
}

export async function getAdminAcademicYearById(
  yearId: string,
): Promise<AdminAcademicYearLoadResult> {
  const id = yearId.trim()
  if (!id) return { ok: false, notFound: true }

  try {
    const supabase = await createClient()
    const { data, error } = await supabase
      .from("academic_years")
      .select("id, name, start_date, end_date, status")
      .eq("id", id)
      .maybeSingle()

    if (error) {
      return { ok: false, message: "Academic year could not be loaded." }
    }
    if (!data) return { ok: false, notFound: true }

    const [programs, semesterCounts, semestersResult] = await Promise.all([
      loadPrograms(supabase),
      loadSemesterCountsByYear(supabase),
      listAdminSemestersForYear(supabase, id),
    ])

    return {
      ok: true,
      year: mapYearRow(
        data as Record<string, unknown>,
        semesterCounts.get(id) ?? 0,
      ),
      semesters: semestersResult,
      programs,
    }
  } catch {
    return { ok: false, message: "Academic year could not be loaded." }
  }
}

/** yyyy-mm-dd from a date column value, or null. */
function isoDate(value: unknown): string | null {
  return value ? String(value).slice(0, 10) : null
}

async function listAdminSemestersForYear(
  supabase: Awaited<ReturnType<typeof createClient>>,
  yearId: string,
): Promise<AdminSemester[]> {
  const [offeringCounts, curriculumCounts] = await Promise.all([
    loadOfferingCountsBySemester(supabase),
    loadSemesterCurriculumCounts(supabase),
  ])
  const { data, error } = await supabase
    .from("semesters")
    .select(
      `
      id,
      name,
      semester_number,
      start_date,
      end_date,
      status,
      academic_year_id,
      academic_years!inner (
        id,
        name
      )
    `,
    )
    .eq("academic_year_id", yearId)

  if (error || !data) return []

  const semesters: AdminSemester[] = []
  for (const row of data) {
    const yearRaw = (row as { academic_years?: unknown }).academic_years
    const year = Array.isArray(yearRaw) ? yearRaw[0] : yearRaw
    if (!year || typeof year !== "object") continue
    const sid = String((row as { id?: string }).id ?? "")
    semesters.push({
      id: sid,
      academicYearId: String((row as { academic_year_id?: string }).academic_year_id ?? ""),
      academicYearName: String((year as { name?: string }).name ?? ""),
      programCode: "—",
      programName: "Shared",
      name: String((row as { name?: string }).name ?? ""),
      semesterNumber: Number((row as { semester_number?: number }).semester_number ?? 0),
      startDate: isoDate((row as { start_date?: unknown }).start_date),
      endDate: isoDate((row as { end_date?: unknown }).end_date),
      status: mapAcademicStatus(String((row as { status?: string }).status ?? "")),
      offeringCount: offeringCounts.get(sid) ?? 0,
      courseCount:
        curriculumCounts.coursesByNumber.get(Number((row as { semester_number?: number }).semester_number ?? 0)) ?? 0,
      studentCount: curriculumCounts.studentsBySemester.get(sid) ?? 0,
    })
  }
  semesters.sort((a, b) => a.semesterNumber - b.semesterNumber)
  return semesters
}

async function loadAcademicYearOptions(
  supabase: Awaited<ReturnType<typeof createClient>>,
): Promise<AcademicYearOption[]> {
  const { data, error } = await supabase
    .from("academic_years")
    .select("id, name, status, start_date, end_date")
    .order("name", { ascending: false })
  if (error || !data) return []
  return data.map((row) => ({
    id: String(row.id ?? ""),
    name: String(row.name ?? ""),
    programCode: "—",
    programName: "All programs",
    yearNumber: 0,
    startDate: row.start_date ? String(row.start_date).slice(0, 10) : null,
    endDate: row.end_date ? String(row.end_date).slice(0, 10) : null,
  }))
}

export async function listAdminSemesters(): Promise<AdminSemestersLoadResult> {
  try {
    const supabase = await createClient()
    const [semestersRes, years, offeringCounts, curriculumCounts] = await Promise.all([
      supabase.from("semesters").select(
        `
          id,
          name,
          semester_number,
          start_date,
          end_date,
          status,
          academic_year_id,
          academic_years!inner (
            id,
            name
          )
        `,
      ),
      loadAcademicYearOptions(supabase),
      loadOfferingCountsBySemester(supabase),
      loadSemesterCurriculumCounts(supabase),
    ])

    if (semestersRes.error) {
      return {
        ok: false,
        message:
          "Semesters could not be loaded. Confirm you are signed in as an admin.",
      }
    }

    const semesters: AdminSemester[] = []

    for (const row of semestersRes.data ?? []) {
      const yearRaw = (row as { academic_years?: unknown }).academic_years
      const year = Array.isArray(yearRaw) ? yearRaw[0] : yearRaw
      if (!year || typeof year !== "object") continue
      const yearId = String((year as { id?: string }).id ?? "")
      const sid = String((row as { id?: string }).id ?? "")
      semesters.push({
        id: sid,
        academicYearId: String(
          (row as { academic_year_id?: string }).academic_year_id ?? yearId,
        ),
        academicYearName: String((year as { name?: string }).name ?? ""),
        programCode: "—",
        programName: "Shared",
        name: String((row as { name?: string }).name ?? ""),
        semesterNumber: Number(
          (row as { semester_number?: number }).semester_number ?? 0,
        ),
        startDate: isoDate((row as { start_date?: unknown }).start_date),
        endDate: isoDate((row as { end_date?: unknown }).end_date),
        status: mapAcademicStatus(
          String((row as { status?: string }).status ?? ""),
        ),
        offeringCount: offeringCounts.get(sid) ?? 0,
        courseCount:
          curriculumCounts.coursesByNumber.get(Number((row as { semester_number?: number }).semester_number ?? 0)) ?? 0,
        studentCount: curriculumCounts.studentsBySemester.get(sid) ?? 0,
      })
    }

    semesters.sort((a, b) => {
      const byYear = a.academicYearName.localeCompare(b.academicYearName)
      if (byYear !== 0) return byYear
      return a.semesterNumber - b.semesterNumber
    })

    return { ok: true, semesters, years }
  } catch {
    return { ok: false, message: "Semesters could not be loaded." }
  }
}

export async function getAdminSemesterById(
  semesterId: string,
): Promise<AdminSemesterLoadResult> {
  const id = semesterId.trim()
  if (!id) return { ok: false, notFound: true }

  try {
    const list = await listAdminSemesters()
    if (!list.ok) return { ok: false, message: list.message }
    const semester = list.semesters.find((item) => item.id === id)
    if (!semester) return { ok: false, notFound: true }
    return {
      ok: true,
      semester,
      years: list.years,
      semesters: list.semesters,
    }
  } catch {
    return { ok: false, message: "Semester could not be loaded." }
  }
}
