import { describe, expect, it } from "vitest"

import { buildActivityReport, buildCensusReport } from "@/lib/admin/reports/build"
import { emptyReportFilters } from "@/lib/admin/reports/filters"
import { loadCensusReport } from "@/lib/admin/reports/load"
import type { EnrollmentFact, ProgramRef, ReportsReader } from "@/lib/admin/reports/types"
import type { PortalSession } from "@/lib/auth/access"

const BSC: ProgramRef = { id: "p-bsc", code: "BSC", name: "BSc Computing", programType: "bachelor" }
const WEB: ProgramRef = { id: "p-web", code: "WEB", name: "Web Basics", programType: "short_course" }

function fact(id: string, programId: string, status: EnrollmentFact["status"], date: string): EnrollmentFact {
  return { id, programId, status, enrollmentDate: date, academicYearId: null, semesterId: null }
}

const FACTS: EnrollmentFact[] = [
  fact("e1", "p-bsc", "active", "2026-01-10"),
  fact("e2", "p-bsc", "pending", "2026-01-20"),
  fact("e3", "p-bsc", "active", "2026-03-02"),
  fact("e4", "p-web", "completed", "2026-03-15"),
]

function session(roles: PortalSession["roles"]): PortalSession {
  return {
    userId: "u1",
    email: "a@ppc.test",
    roles,
    displayName: "A",
    initials: "A",
    mustChangePassword: false,
  }
}

function fakeReader(): ReportsReader {
  return {
    fetchEnrollmentFacts: async () => ({ ok: true, rows: FACTS, total: FACTS.length }),
    fetchPrograms: async () => ({ ok: true, rows: [BSC, WEB], total: 2 }),
    fetchAcademicYears: async () => ({ ok: true, rows: [], total: 0 }),
    fetchSemesters: async () => ({ ok: true, rows: [], total: 0 }),
  }
}

describe("buildCensusReport", () => {
  it("counts enrollment rows per program and status, busiest program first", () => {
    const report = buildCensusReport(FACTS, [WEB, BSC], emptyReportFilters())
    expect(report.total).toBe(4)
    expect(report.statuses).toMatchObject({ active: 2, pending: 1, completed: 1 })
    expect(report.programs.map((row) => [row.code, row.total])).toEqual([
      ["BSC", 3],
      ["WEB", 1],
    ])
    expect(report.programs[1]?.structure).toBe("short_course")
  })

  it("keeps programs with no records and marks unknown programs", () => {
    const report = buildCensusReport([fact("x", "p-gone", "active", "2026-02-01")], [BSC], emptyReportFilters())
    expect(report.programs.find((row) => row.code === "BSC")?.total).toBe(0)
    expect(report.programs.find((row) => row.programId === "p-gone")?.programType).toBe("unknown")
  })
})

describe("buildActivityReport", () => {
  it("lists every month in range, including empty ones", () => {
    const report = buildActivityReport(FACTS, emptyReportFilters())
    expect(report.months.map((m) => [m.key, m.total])).toEqual([
      ["2026-01", 2],
      ["2026-02", 0],
      ["2026-03", 2],
    ])
    expect(report.months[0]?.label).toBe("January 2026")
  })

  it("uses the date filters as the month range", () => {
    const filters = { ...emptyReportFilters(), dateFrom: "2025-12-01", dateTo: "2026-01-31" }
    const report = buildActivityReport(FACTS.slice(0, 2), filters)
    expect(report.months.map((m) => m.key)).toEqual(["2025-12", "2026-01"])
  })

  it("returns no months when there are no records and no dates", () => {
    expect(buildActivityReport([], emptyReportFilters()).months).toEqual([])
  })
})

describe("loadCensusReport", () => {
  it("refuses non-admins before reading any data", async () => {
    let read = false
    const result = await loadCensusReport(
      {},
      {
        loadSession: async () => session(["student"]),
        createReader: async () => {
          read = true
          return fakeReader()
        },
      },
    )
    expect(read).toBe(false)
    expect(result.report).toBeNull()
    expect(result.error).toMatch(/admin/i)
  })

  it("rejects malformed filters instead of ignoring them", async () => {
    const result = await loadCensusReport(
      { programId: "not-a-uuid" },
      { loadSession: async () => session(["admin"]), createReader: async () => fakeReader() },
    )
    expect(result.report).toBeNull()
    expect(result.error).toMatch(/database id/)
  })

  it("builds the report for admins", async () => {
    const result = await loadCensusReport(
      {},
      { loadSession: async () => session(["admin"]), createReader: async () => fakeReader() },
    )
    expect(result.error).toBeNull()
    expect(result.report?.total).toBe(4)
    expect(result.context.programs).toHaveLength(2)
  })
})
