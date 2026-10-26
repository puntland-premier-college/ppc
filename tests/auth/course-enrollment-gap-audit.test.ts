import { describe, expect, it } from "vitest"

import {
  buildProposedCourseEnrollmentRepairs,
  findMissingCourseEnrollmentGaps,
} from "@/lib/admin/course-enrollment-gap-audit"

const enrollmentBase = {
  studentId: "stu-1",
  studentNumber: "PPC-2026-003",
  programId: "prog-dph",
  programCode: "DPH101",
  programName: "Diploma in Pharmacy",
  programType: "diploma",
  status: "active",
  semesterId: "sem-1",
  academicYearName: "2026-2027",
  semesterName: "Semester One",
}

const offeringBase = {
  offeringId: "off-ph001",
  status: "active",
  semesterId: "sem-1",
  programId: "prog-dph",
  courseId: "course-ph001",
  courseCode: "PH001",
  courseTitle: "Introduction to Pharmacy",
}

describe("findMissingCourseEnrollmentGaps", () => {
  it("identifies active enrollment missing an eligible active offering", () => {
    const gaps = findMissingCourseEnrollmentGaps({
      enrollments: [{ ...enrollmentBase, enrollmentId: "enr-1" }],
      offerings: [offeringBase],
      existingPairs: [],
    })
    expect(gaps).toHaveLength(1)
    expect(gaps[0]).toMatchObject({
      enrollmentId: "enr-1",
      offeringId: "off-ph001",
      courseCode: "PH001",
      programCode: "DPH101",
      studentNumber: "PPC-2026-003",
    })
  })

  it("excludes pairs that already have a course enrollment", () => {
    const gaps = findMissingCourseEnrollmentGaps({
      enrollments: [{ ...enrollmentBase, enrollmentId: "enr-1" }],
      offerings: [offeringBase],
      existingPairs: [
        { enrollmentId: "enr-1", courseOfferingId: "off-ph001" },
      ],
    })
    expect(gaps).toHaveLength(0)
  })

  it("excludes pending enrollments and inactive/wrong-semester offerings", () => {
    const gaps = findMissingCourseEnrollmentGaps({
      enrollments: [
        { ...enrollmentBase, enrollmentId: "enr-pending", status: "pending" },
        {
          ...enrollmentBase,
          enrollmentId: "enr-active",
          status: "active",
        },
      ],
      offerings: [
        { ...offeringBase, offeringId: "off-planned", status: "planned" },
        {
          ...offeringBase,
          offeringId: "off-other-sem",
          semesterId: "sem-2",
        },
        {
          ...offeringBase,
          offeringId: "off-other-prog",
          programId: "prog-other",
        },
        { ...offeringBase, offeringId: "off-match" },
      ],
      existingPairs: [],
    })
    expect(gaps).toHaveLength(1)
    expect(gaps[0].offeringId).toBe("off-match")
    expect(gaps[0].enrollmentId).toBe("enr-active")
  })

  it("excludes short courses and enrollments without semester", () => {
    const gaps = findMissingCourseEnrollmentGaps({
      enrollments: [
        {
          ...enrollmentBase,
          enrollmentId: "enr-short",
          programType: "short_course",
        },
        {
          ...enrollmentBase,
          enrollmentId: "enr-no-sem",
          semesterId: null,
        },
      ],
      offerings: [offeringBase],
      existingPairs: [],
    })
    expect(gaps).toHaveLength(0)
  })

  it("does not produce duplicate gap rows for the same pair", () => {
    const gaps = findMissingCourseEnrollmentGaps({
      enrollments: [
        { ...enrollmentBase, enrollmentId: "enr-1" },
        { ...enrollmentBase, enrollmentId: "enr-1" },
      ],
      offerings: [offeringBase, { ...offeringBase }],
      existingPairs: [],
    })
    expect(gaps).toHaveLength(1)
  })

  it("excludes programs that simply have no eligible offerings", () => {
    const gaps = findMissingCourseEnrollmentGaps({
      enrollments: [{ ...enrollmentBase, enrollmentId: "enr-1" }],
      offerings: [],
      existingPairs: [],
    })
    expect(gaps).toHaveLength(0)
  })
})

describe("buildProposedCourseEnrollmentRepairs", () => {
  it("returns review-only repair scope without executing writes", () => {
    const gaps = findMissingCourseEnrollmentGaps({
      enrollments: [{ ...enrollmentBase, enrollmentId: "enr-1" }],
      offerings: [offeringBase],
      existingPairs: [],
    })
    const proposed = buildProposedCourseEnrollmentRepairs(gaps)
    expect(proposed).toEqual([
      {
        enrollmentId: "enr-1",
        courseOfferingId: "off-ph001",
        status: "enrolled",
        studentNumber: "PPC-2026-003",
        programCode: "DPH101",
        courseCode: "PH001",
      },
    ])
  })
})
