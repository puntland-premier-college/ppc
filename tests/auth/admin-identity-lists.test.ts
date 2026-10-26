import { readFileSync } from "node:fs"
import { join } from "node:path"
import { describe, expect, it } from "vitest"

const ROOT = join(__dirname, "../..")

describe("admin identity list wiring", () => {
  it("student list/page load from server identity helper, not mock data module", () => {
    const page = readFileSync(join(ROOT, "app/admin/students/page.tsx"), "utf8")
    const list = readFileSync(
      join(ROOT, "components/admin/students/students-list.tsx"),
      "utf8",
    )
    const identity = readFileSync(join(ROOT, "lib/admin/identity.ts"), "utf8")

    expect(page).toMatch(/listAdminStudents/)
    expect(page).not.toMatch(/from ['"]@\/data\/students['"]/)
    expect(list).not.toMatch(/from ['"]@\/data\/students['"]/)
    expect(list).toMatch(/loadError/)
    expect(identity).toMatch(/from\("student_profiles"\)/)
    expect(identity).toMatch(/createClient/)
    expect(identity).not.toMatch(/NEXT_PUBLIC_.*SERVICE_ROLE/)
  })

  it("instructor list/page load from server identity helper, not mock data module", () => {
    const page = readFileSync(join(ROOT, "app/admin/instructors/page.tsx"), "utf8")
    const list = readFileSync(
      join(ROOT, "components/admin/instructors/instructors-list.tsx"),
      "utf8",
    )
    const identity = readFileSync(join(ROOT, "lib/admin/identity.ts"), "utf8")

    expect(page).toMatch(/listAdminInstructors/)
    expect(page).not.toMatch(/from ['"]@\/data\/instructors['"]/)
    expect(list).not.toMatch(/from ['"]@\/data\/instructors['"]/)
    expect(list).toMatch(/loadError/)
    expect(identity).toMatch(/from\("instructor_profiles"\)/)
    expect(identity).toMatch(/createClient/)
    expect(identity).not.toMatch(/createPrivilegedClient/)
    expect(identity).toMatch(/authenticated admin session/)
  })

  it("detail routes resolve by official numbers via identity helpers", () => {
    const studentDetail = readFileSync(
      join(ROOT, "app/admin/students/[studentId]/page.tsx"),
      "utf8",
    )
    const instructorDetail = readFileSync(
      join(ROOT, "app/admin/instructors/[instructorId]/page.tsx"),
      "utf8",
    )
    expect(studentDetail).toMatch(/getAdminStudentByNumber/)
    expect(studentDetail).not.toMatch(/from ['"]@\/data\/students['"]/)
    expect(instructorDetail).toMatch(/getAdminInstructorByNumber/)
    expect(instructorDetail).not.toMatch(/from ['"]@\/data\/instructors['"]/)
  })

  it("identity module stays server-oriented (no client directive)", () => {
    const identity = readFileSync(join(ROOT, "lib/admin/identity.ts"), "utf8")
    expect(identity).not.toMatch(/^['"]use client['"]/m)
    expect(identity).not.toMatch(/lib\/supabase\/client/)
  })
})
