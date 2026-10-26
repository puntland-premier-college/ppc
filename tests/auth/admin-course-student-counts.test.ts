import { describe, expect, it } from "vitest"

import { aggregateDistinctStudentCountsByCourse } from "@/lib/admin/courses"

describe("aggregateDistinctStudentCountsByCourse", () => {
  it("counts distinct students per course across offerings", () => {
    const counts = aggregateDistinctStudentCountsByCourse([
      {
        status: "enrolled",
        course_offerings: { course_id: "course-ph001" },
        enrollments: { student_id: "student-a" },
      },
      {
        status: "completed",
        course_offerings: { course_id: "course-ph001" },
        enrollments: { student_id: "student-b" },
      },
      {
        status: "enrolled",
        course_offerings: { course_id: "course-ph001" },
        enrollments: { student_id: "student-a" },
      },
      {
        status: "enrolled",
        course_offerings: { course_id: "course-other" },
        enrollments: { student_id: "student-a" },
      },
    ])
    expect(counts.get("course-ph001")).toBe(2)
    expect(counts.get("course-other")).toBe(1)
  })

  it("ignores ineligible course-enrollment statuses", () => {
    const counts = aggregateDistinctStudentCountsByCourse([
      {
        status: "dropped",
        course_offerings: { course_id: "course-ph001" },
        enrollments: { student_id: "student-a" },
      },
      {
        status: "withdrawn",
        course_offerings: { course_id: "course-ph001" },
        enrollments: { student_id: "student-b" },
      },
      {
        status: "failed",
        course_offerings: { course_id: "course-ph001" },
        enrollments: { student_id: "student-c" },
      },
    ])
    expect(counts.size).toBe(0)
  })

  it("returns zero-equivalent empty map when offering or student is missing", () => {
    const counts = aggregateDistinctStudentCountsByCourse([
      {
        status: "enrolled",
        course_offerings: null,
        enrollments: { student_id: "student-a" },
      },
      {
        status: "enrolled",
        course_offerings: { course_id: "course-ph001" },
        enrollments: null,
      },
    ])
    expect(counts.size).toBe(0)
  })
})
