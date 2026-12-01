import type {
  ReportFilterContext,
  ReportsReader,
} from "@/lib/admin/reports/types"

export type { ReportFilterContext }

/** Programs, academic years, and semesters used as report filter options. */
export async function readReportFilterContext(
  reader: Pick<ReportsReader, "fetchPrograms" | "fetchAcademicYears" | "fetchSemesters">,
): Promise<
  | { ok: true; context: ReportFilterContext }
  | { ok: false; state: "error" | "unavailable"; message: string }
> {
  const [programs, academicYears, semesters] = await Promise.all([
    reader.fetchPrograms(),
    reader.fetchAcademicYears(),
    reader.fetchSemesters(),
  ])
  if (!programs.ok) return programs
  if (!academicYears.ok) return academicYears
  if (!semesters.ok) return semesters
  return {
    ok: true,
    context: {
      programs: programs.rows,
      academicYears: academicYears.rows,
      semesters: semesters.rows,
    },
  }
}

export function emptyFilterContext(): ReportFilterContext {
  return { programs: [], academicYears: [], semesters: [] }
}
