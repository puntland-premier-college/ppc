import { describe, expect, it } from "vitest"

import { pickOfferingForAssignment } from "@/lib/admin/course-mutations"
import { formatSemesterDates, semesterLabel } from "@/lib/admin/curriculum-shared"

const offerings = [
  { id: "other-program", status: "active", program_id: "p2", semester_id: "s1", instructor_id: "i1" },
  { id: "dn-s1-assigned", status: "active", program_id: "p1", semester_id: "s1", instructor_id: "i1" },
  { id: "dn-s3-open", status: "active", program_id: "p1", semester_id: "s3", instructor_id: null },
  { id: "dn-s1-cancelled", status: "cancelled", program_id: "p1", semester_id: "s9", instructor_id: null },
]

describe("unified semesters", () => {
  it("names curriculum semesters like Academic Management", () => {
    expect(semesterLabel(3)).toBe("Semester 3")
  })

  it("formats semester dates", () => {
    expect(formatSemesterDates("2026-09-01", "2027-01-31")).toBe("1 Sept 2026 – 31 Jan 2027".replace("Sept", new Date(Date.UTC(2026, 8, 1)).toLocaleDateString("en-GB", { month: "short", timeZone: "UTC" })))
    expect(formatSemesterDates(null, null)).toBe("")
  })

  it("assigns to the exact program semester offering first", () => {
    expect(pickOfferingForAssignment(offerings, "p1", "s3")?.id).toBe("dn-s3-open")
    expect(pickOfferingForAssignment(offerings, "p1", "s1")?.id).toBe("dn-s1-assigned")
  })

  it("falls back to an unassigned offering of the program, never another program", () => {
    expect(pickOfferingForAssignment(offerings, "p1", "")?.id).toBe("dn-s3-open")
    expect(pickOfferingForAssignment(offerings, "p3", "s1")).toBeUndefined()
  })

  it("ignores cancelled offerings when matching a program semester", () => {
    expect(pickOfferingForAssignment(offerings, "p1", "s9")?.id).toBe("dn-s3-open")
  })

  it("keeps the old primary-offering behaviour when no program is given", () => {
    expect(pickOfferingForAssignment(offerings, "", "")?.status).toBe("active")
  })
})
