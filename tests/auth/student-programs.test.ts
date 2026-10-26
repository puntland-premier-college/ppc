import { describe, expect, it } from "vitest"

import {
  accentForProgramType,
  mapEnrollmentFilterStatus,
  mapEnrollmentStatusLabel,
  mapProgramTypeLabel,
  mapStudentEnrollmentProgramRow,
} from "@/lib/student/programs"

describe("student program mappers", () => {
  it("maps program types and accents", () => {
    expect(mapProgramTypeLabel("bachelor")).toBe("Bachelor Degree")
    expect(mapProgramTypeLabel("diploma")).toBe("Diploma")
    expect(mapProgramTypeLabel("short_course")).toBe("Short Course")
    expect(accentForProgramType("bachelor")).toBe("navy")
    expect(accentForProgramType("diploma")).toBe("orange")
    expect(accentForProgramType("short_course")).toBe("gold")
  })

  it("maps enrollment status for filters and labels", () => {
    expect(mapEnrollmentFilterStatus("active")).toBe("In progress")
    expect(mapEnrollmentFilterStatus("completed")).toBe("Completed")
    expect(mapEnrollmentFilterStatus("pending")).toBe("Other")
    expect(mapEnrollmentStatusLabel("active")).toBe("In progress")
    expect(mapEnrollmentStatusLabel("cancelled")).toBe("Cancelled")
  })

  it("maps a visible program enrollment without inventing progress", () => {
    const mapped = mapStudentEnrollmentProgramRow({
      id: "enr-1",
      status: "active",
      programs: {
        id: "prog-1",
        code: "BCS",
        name: "Bachelor of Computer Science",
        program_type: "bachelor",
        status: "active",
      },
      academic_years: { id: "y1", name: "2026-2027", year_number: 1 },
      semesters: { id: "s1", name: "Semester 1", semester_number: 1 },
      course_enrollments: [{ id: "ce-1", status: "enrolled" }, { id: "ce-2", status: "enrolled" }],
    })

    expect(mapped).toMatchObject({
      enrollmentId: "enr-1",
      programCode: "BCS",
      title: "Bachelor of Computer Science",
      courseCount: 2,
      filterStatus: "In progress",
      statusLabel: "In progress",
      progressPercent: null,
      nextFocus: null,
      continueHref: null,
    })
    expect(mapped?.level).toContain("2026-2027")
  })

  it("keeps the enrollment when program details are hidden by RLS", () => {
    const mapped = mapStudentEnrollmentProgramRow({
      id: "enr-2",
      status: "active",
      programs: null,
      academic_years: null,
      semesters: null,
      course_enrollments: [],
    })

    expect(mapped).toMatchObject({
      enrollmentId: "enr-2",
      programUuid: null,
      programCode: null,
      title: "Program details unavailable",
      courseCount: 0,
      progressPercent: null,
      continueHref: null,
    })
  })

  it("shows Diploma in Pharmacy program with zero course enrollments (PH001 gap)", () => {
    const mapped = mapStudentEnrollmentProgramRow({
      id: "6df261b5-a5cc-4135-8771-6b84f28f0553",
      status: "active",
      programs: {
        id: "ba78394a-118c-4ea2-92d7-445255dd51de",
        code: "DPH101",
        name: "Diploma in Pharmacy",
        program_type: "diploma",
        status: "active",
      },
      academic_years: { id: "y1", name: "2026-2027", year_number: 1 },
      semesters: { id: "s1", name: "Semester One", semester_number: 1 },
      course_enrollments: [],
    })

    expect(mapped).toMatchObject({
      programCode: "DPH101",
      title: "Diploma in Pharmacy",
      typeLabel: "Diploma",
      courseCount: 0,
      continueHref: null,
      filterStatus: "In progress",
    })
  })
})
