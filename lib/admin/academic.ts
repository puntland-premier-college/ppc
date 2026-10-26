/**
 * Server-only admin academic year / semester reads.
 * Call only after requirePortal("admin") / verified admin session.
 * Never import from Client Components.
 *
 * Schema (stage2): no start/end date columns on academic_years or semesters.
 */

import { createClient } from "@/lib/supabase/server"

export type AcademicStatus = "Active" | "Draft" | "Archived"

export type AdminAcademicYear = {
  id: string
  programId: string
  programCode: string
  programName: string
  name: string
  yearNumber: number
  status: AcademicStatus
  semesterCount: number
}

export type AdminSemester = {
  id: string
  academicYearId: string
  academicYearName: string
  programCode: string
  programName: string
  name: string
  semesterNumber: number
  status: AcademicStatus
  offeringCount: number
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
}

export function mapAcademicStatus(db: string): AcademicStatus {
  switch (db) {
    case "active":
      return "Active"
    case "archived":
      return "Archived"
    case "inactive":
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

export async function listAdminAcademicYears(): Promise<AdminAcademicYearsLoadResult> {
  try {
    const supabase = await createClient()
    const { data, error } = await supabase.from("academic_years").select(
      `
        id,
        name,
        year_number,
        status,
        program_id,
        programs!inner (
          id,
          code,
          name
        )
      `,
    )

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

    const years: AdminAcademicYear[] = []
    for (const row of data ?? []) {
      const programRaw = (row as { programs?: unknown }).programs
      const program = Array.isArray(programRaw) ? programRaw[0] : programRaw
      if (!program || typeof program !== "object") continue
      const id = String((row as { id?: string }).id ?? "")
      years.push({
        id,
        programId: String((program as { id?: string }).id ?? ""),
        programCode: String((program as { code?: string }).code ?? ""),
        programName: String((program as { name?: string }).name ?? ""),
        name: String((row as { name?: string }).name ?? ""),
        yearNumber: Number((row as { year_number?: number }).year_number ?? 0),
        status: mapAcademicStatus(String((row as { status?: string }).status ?? "")),
        semesterCount: semesterCounts.get(id) ?? 0,
      })
    }
    years.sort((a, b) => {
      const byProgram = a.programCode.localeCompare(b.programCode)
      if (byProgram !== 0) return byProgram
      return a.yearNumber - b.yearNumber
    })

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
      .select(
        `
        id,
        name,
        year_number,
        status,
        program_id,
        programs!inner (
          id,
          code,
          name
        )
      `,
      )
      .eq("id", id)
      .maybeSingle()

    if (error) {
      return { ok: false, message: "Academic year could not be loaded." }
    }
    if (!data) return { ok: false, notFound: true }

    const programRaw = (data as { programs?: unknown }).programs
    const program = Array.isArray(programRaw) ? programRaw[0] : programRaw
    if (!program || typeof program !== "object") {
      return { ok: false, notFound: true }
    }

    const [programs, semesterCounts, semestersResult] = await Promise.all([
      loadPrograms(supabase),
      loadSemesterCountsByYear(supabase),
      listAdminSemestersForYear(supabase, id),
    ])

    const year: AdminAcademicYear = {
      id,
      programId: String((program as { id?: string }).id ?? ""),
      programCode: String((program as { code?: string }).code ?? ""),
      programName: String((program as { name?: string }).name ?? ""),
      name: String((data as { name?: string }).name ?? ""),
      yearNumber: Number((data as { year_number?: number }).year_number ?? 0),
      status: mapAcademicStatus(String((data as { status?: string }).status ?? "")),
      semesterCount: semesterCounts.get(id) ?? 0,
    }

    return { ok: true, year, semesters: semestersResult, programs }
  } catch {
    return { ok: false, message: "Academic year could not be loaded." }
  }
}

async function listAdminSemestersForYear(
  supabase: Awaited<ReturnType<typeof createClient>>,
  yearId: string,
): Promise<AdminSemester[]> {
  const offeringCounts = await loadOfferingCountsBySemester(supabase)
  const { data, error } = await supabase
    .from("semesters")
    .select(
      `
      id,
      name,
      semester_number,
      status,
      academic_year_id,
      academic_years!inner (
        id,
        name,
        programs!inner (
          code,
          name
        )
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
    const programRaw = (year as { programs?: unknown }).programs
    const program = Array.isArray(programRaw) ? programRaw[0] : programRaw
    if (!program || typeof program !== "object") continue
    const sid = String((row as { id?: string }).id ?? "")
    semesters.push({
      id: sid,
      academicYearId: String((row as { academic_year_id?: string }).academic_year_id ?? ""),
      academicYearName: String((year as { name?: string }).name ?? ""),
      programCode: String((program as { code?: string }).code ?? ""),
      programName: String((program as { name?: string }).name ?? ""),
      name: String((row as { name?: string }).name ?? ""),
      semesterNumber: Number((row as { semester_number?: number }).semester_number ?? 0),
      status: mapAcademicStatus(String((row as { status?: string }).status ?? "")),
      offeringCount: offeringCounts.get(sid) ?? 0,
    })
  }
  semesters.sort((a, b) => a.semesterNumber - b.semesterNumber)
  return semesters
}

async function loadAcademicYearOptions(
  supabase: Awaited<ReturnType<typeof createClient>>,
): Promise<AcademicYearOption[]> {
  const { data, error } = await supabase.from("academic_years").select(
    `
      id,
      name,
      year_number,
      programs!inner (
        code,
        name
      )
    `,
  )
  if (error || !data) return []
  const years: AcademicYearOption[] = []
  for (const row of data) {
    const programRaw = (row as { programs?: unknown }).programs
    const program = Array.isArray(programRaw) ? programRaw[0] : programRaw
    if (!program || typeof program !== "object") continue
    years.push({
      id: String((row as { id?: string }).id ?? ""),
      name: String((row as { name?: string }).name ?? ""),
      programCode: String((program as { code?: string }).code ?? ""),
      programName: String((program as { name?: string }).name ?? ""),
      yearNumber: Number((row as { year_number?: number }).year_number ?? 0),
    })
  }
  years.sort((a, b) => {
    const byProgram = a.programCode.localeCompare(b.programCode)
    if (byProgram !== 0) return byProgram
    return a.yearNumber - b.yearNumber
  })
  return years
}

export async function listAdminSemesters(): Promise<AdminSemestersLoadResult> {
  try {
    const supabase = await createClient()
    const [semestersRes, years, offeringCounts] = await Promise.all([
      supabase.from("semesters").select(
        `
          id,
          name,
          semester_number,
          status,
          academic_year_id,
          academic_years!inner (
            id,
            name,
            year_number,
            programs!inner (
              id,
              code,
              name
            )
          )
        `,
      ),
      loadAcademicYearOptions(supabase),
      loadOfferingCountsBySemester(supabase),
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
      const programRaw = (year as { programs?: unknown }).programs
      const program = Array.isArray(programRaw) ? programRaw[0] : programRaw
      if (!program || typeof program !== "object") continue
      const yearId = String((year as { id?: string }).id ?? "")
      const sid = String((row as { id?: string }).id ?? "")
      semesters.push({
        id: sid,
        academicYearId: String(
          (row as { academic_year_id?: string }).academic_year_id ?? yearId,
        ),
        academicYearName: String((year as { name?: string }).name ?? ""),
        programCode: String((program as { code?: string }).code ?? ""),
        programName: String((program as { name?: string }).name ?? ""),
        name: String((row as { name?: string }).name ?? ""),
        semesterNumber: Number(
          (row as { semester_number?: number }).semester_number ?? 0,
        ),
        status: mapAcademicStatus(
          String((row as { status?: string }).status ?? ""),
        ),
        offeringCount: offeringCounts.get(sid) ?? 0,
      })
    }

    semesters.sort((a, b) => {
      const byProgram = a.programCode.localeCompare(b.programCode)
      if (byProgram !== 0) return byProgram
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
    return { ok: true, semester, years: list.years }
  } catch {
    return { ok: false, message: "Semester could not be loaded." }
  }
}
