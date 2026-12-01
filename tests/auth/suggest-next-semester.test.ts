import { describe, expect, it } from "vitest"

import {
  nextSemesterNumber,
  parseNumberedSemesterName,
  suggestNextSemester,
  suggestSemesterDates,
  usedSemesterNumbers,
} from "@/lib/admin/suggest-next-semester"

describe("suggestNextSemester", () => {
  it("suggests Semester 1 when none exist", () => {
    expect(suggestNextSemester([])).toMatchObject({
      name: "Semester 1",
      semesterNumber: 1,
    })
  })

  it("suggests Semester 2 when Semester 1 exists", () => {
    expect(
      suggestNextSemester([{ name: "Semester 1", semesterNumber: 1 }]),
    ).toMatchObject({
      name: "Semester 2",
      semesterNumber: 2,
    })
  })

  it("suggests Semester 3 when 1 and 2 exist", () => {
    expect(
      suggestNextSemester([
        { name: "Semester 1", semesterNumber: 1 },
        { name: "Semester 2", semesterNumber: 2 },
      ]),
    ).toMatchObject({
      name: "Semester 3",
      semesterNumber: 3,
    })
  })

  it("fills gaps when Semester 1 and 3 exist", () => {
    expect(
      suggestNextSemester([
        { name: "Semester 1", semesterNumber: 1 },
        { name: "Semester 3", semesterNumber: 3 },
      ]),
    ).toMatchObject({
      name: "Semester 2",
      semesterNumber: 2,
    })
  })

  it("ignores custom names for gap fill but respects their numbers", () => {
    const used = usedSemesterNumbers([
      { name: "First Term", semesterNumber: 1 },
      { name: "Spring Semester", semesterNumber: 2 },
    ])
    expect(parseNumberedSemesterName("First Term")).toBeNull()
    expect(nextSemesterNumber(used)).toBe(3)
    expect(
      suggestNextSemester([
        { name: "First Term", semesterNumber: 1 },
        { name: "Spring Semester", semesterNumber: 2 },
      ]).name,
    ).toBe("Semester 3")
  })

  it("suggests date windows from the academic year span", () => {
    const first = suggestSemesterDates("2026-09-01", "2027-06-30", 1, 0)
    const second = suggestSemesterDates("2026-09-01", "2027-06-30", 2, 1)
    expect(first.startDate).toBe("2026-09-01")
    expect(first.endDate < second.startDate || first.endDate <= second.startDate).toBe(true)
    expect(second.endDate).toBe("2027-06-30")
    expect(first.startDate < first.endDate).toBe(true)
    expect(second.startDate < second.endDate).toBe(true)
  })

  it("returns empty dates when the year has no calendar span", () => {
    expect(suggestSemesterDates(null, null, 1, 0)).toEqual({
      startDate: "",
      endDate: "",
    })
  })
})
