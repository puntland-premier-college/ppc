import { describe, expect, it } from "vitest"

import {
  DEFAULT_ACADEMIC_CALENDAR,
  maxAcademicYearStartYear,
  parseAcademicYearStartYear,
  suggestNextAcademicYear,
} from "@/lib/admin/suggest-next-academic-year"

describe("suggestNextAcademicYear", () => {
  it("parses en-dash and hyphen year labels", () => {
    expect(parseAcademicYearStartYear("2026–2027")).toBe(2026)
    expect(parseAcademicYearStartYear("2026-2027")).toBe(2026)
    expect(parseAcademicYearStartYear("bad")).toBeNull()
    expect(parseAcademicYearStartYear("2026–2028")).toBeNull()
  })

  it("suggests the next year after the current academic year", () => {
    const next = suggestNextAcademicYear(["2025–2026", "2026–2027"])
    expect(next).toEqual({
      label: "2027–2028",
      startDate: "2027-09-01",
      endDate: "2028-06-30",
      startYear: 2027,
    })
    expect(DEFAULT_ACADEMIC_CALENDAR).toMatchObject({
      startMonth: 9,
      startDay: 1,
      endMonth: 6,
      endDay: 30,
    })
  })

  it("uses configurable calendar defaults when no years exist", () => {
    const next = suggestNextAcademicYear([], new Date("2026-10-15T00:00:00Z"))
    expect(next.label).toBe("2026–2027")
    expect(next.startDate).toBe("2026-09-01")
    expect(next.endDate).toBe("2027-06-30")

    const beforeSep = suggestNextAcademicYear([], new Date("2026-03-01T00:00:00Z"))
    expect(beforeSep.startYear).toBe(2025)
    expect(beforeSep.label).toBe("2025–2026")
  })

  it("finds the max start year across mixed labels", () => {
    expect(maxAcademicYearStartYear(["AY1", "2024-2025", "2026–2027"])).toBe(2026)
  })
})
