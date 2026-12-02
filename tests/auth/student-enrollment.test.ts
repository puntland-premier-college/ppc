import { describe, expect, it } from "vitest"

import { changeEnrollmentStatus, moveToSemester } from "@/lib/admin/student-enrollment"
import type { PortalSession } from "@/lib/auth/access"

function session(roles: PortalSession["roles"]): PortalSession {
  return { userId: "a1", email: "a@ppc.test", roles, displayName: "A", initials: "A", mustChangePassword: false }
}

/** Records every write so tests can prove nothing changed on refusals. */
function client(rows: { enrollment?: Record<string, unknown> | null; semester?: Record<string, unknown> | null }) {
  const writes: string[] = []
  const from = (table: string) => {
    const chain: Record<string, unknown> = {
      select: () => chain,
      eq: () => chain,
      insert: () => {
        writes.push(`insert:${table}`)
        return chain
      },
      update: () => {
        writes.push(`update:${table}`)
        return chain
      },
      maybeSingle: async () => ({
        data: table === "enrollments" ? (rows.enrollment ?? null) : table === "semesters" ? (rows.semester ?? null) : null,
        error: null,
      }),
    }
    return chain
  }
  return { client: { from } as never, writes }
}

const admin = async () => session(["admin"])

describe("changeEnrollmentStatus", () => {
  it("only accepts the four profile-page statuses", async () => {
    const result = await changeEnrollmentStatus("e1", "Pending", { loadSession: admin })
    expect(result).toMatchObject({ ok: false, code: "validation" })
  })
})

describe("moveToSemester", () => {
  it("refuses non-admins", async () => {
    const result = await moveToSemester(
      { enrollmentId: "e1", semesterId: "s2" },
      { loadSession: async () => session(["instructor"]) },
    )
    expect(result).toMatchObject({ ok: false, code: "forbidden" })
  })

  it("refuses the semester the student is already in, without writing", async () => {
    const { client: c, writes } = client({
      enrollment: { id: "e1", student_id: "u1", program_id: "p1", semester_id: "s1", status: "active" },
      semester: { id: "s1", academic_year_id: "y1", name: "Semester 1" },
    })
    const result = await moveToSemester({ enrollmentId: "e1", semesterId: "s1" }, { loadSession: admin, createSessionClient: async () => c })
    expect(result).toMatchObject({ ok: false, code: "validation" })
    expect(writes).toEqual([])
  })

  it("reports a missing enrollment or semester without writing", async () => {
    const { client: c, writes } = client({ enrollment: null, semester: { id: "s2", academic_year_id: "y1", name: "Semester 2" } })
    expect(await moveToSemester({ enrollmentId: "x", semesterId: "s2" }, { loadSession: admin, createSessionClient: async () => c }))
      .toMatchObject({ ok: false, code: "not_found" })
    expect(writes).toEqual([])
  })
})
