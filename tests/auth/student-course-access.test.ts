import { readFileSync } from "node:fs"
import { join } from "node:path"
import { describe, expect, it } from "vitest"

const ROOT = join(__dirname, "../..")

describe("student course access contracts", () => {
  it("requires course_enrollments for learning access, not program enrollment alone", () => {
    const learning = readFileSync(join(ROOT, "lib/student/learning.ts"), "utf8")
    expect(learning).toMatch(
      /Course access requires course_enrollments — never program enrollment alone/,
    )
    expect(learning).toMatch(/\.from\("course_enrollments"\)/)
    expect(learning).toMatch(/\.in\("status", \["enrolled", "completed"\]\)/)
    expect(learning).toMatch(/emptyEnrollment:\s*true/)
    expect(learning).toMatch(
      /You are not enrolled in this course offering yet/,
    )
  })

  it("renders Course unavailable when enrollment is missing", () => {
    const ui = readFileSync(
      join(ROOT, "components/student/courses/course-learning.tsx"),
      "utf8",
    )
    const page = readFileSync(
      join(ROOT, "app/student/courses/[courseCode]/page.tsx"),
      "utf8",
    )
    expect(ui).toMatch(/This course is not available to you/)
    expect(page).toMatch(/emptyMessage/)
    expect(page).toMatch(/getStudentCourseByCode/)
  })

  it("keeps My Courses copy aligned with course-enrollment authorization", () => {
    const list = readFileSync(
      join(ROOT, "components/student/courses/courses-list.tsx"),
      "utf8",
    )
    // Copy must not promise access from program enrollment: courses appear once registered for classes.
    expect(list).toMatch(/You have no courses yet/)
    expect(list).toMatch(/registers you for this semester/)
    expect(list).not.toMatch(/enrolled in (your|a) program/i)
  })
})
