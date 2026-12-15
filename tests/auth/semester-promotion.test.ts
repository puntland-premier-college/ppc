import { describe, expect, it } from "vitest"

import type { PortalSession } from "@/lib/auth/access"
import { promoteStudents } from "@/lib/admin/student-enrollment"

function session(roles: PortalSession["roles"]): PortalSession {
  return {
    userId: "admin-1",
    email: "admin@example.com",
    roles,
    displayName: "Admin",
    initials: "A",
    mustChangePassword: false,
  }
}

/** Answers the eligibility query with the given enrollment ids. */
function clientReturning(ids: string[]) {
  const filters: Array<[string, unknown]> = []
  const builder: Record<string, unknown> = {
    select: () => builder,
    in: (k: string, v: unknown) => (filters.push([k, v]), builder),
    eq: (k: string, v: unknown) => (filters.push([k, v]), builder),
    then: (resolve: (v: unknown) => unknown) => Promise.resolve({ data: ids.map((id) => ({ id })), error: null }).then(resolve),
  }
  return { client: { from: () => builder }, filters }
}

const admin = { loadSession: async () => session(["admin"]) }
const base = { programId: "p1", fromSemesterId: "s1", toSemesterId: "s2" }

describe("promote students", () => {
  it("rejects non-admins", async () => {
    const r = await promoteStudents({ ...base, enrollmentIds: ["e1"] }, { loadSession: async () => session(["student"]) })
    expect(r.ok).toBe(false)
  })

  it("needs at least one student and a different target semester", async () => {
    expect((await promoteStudents({ ...base, enrollmentIds: [] }, admin)).ok).toBe(false)
    expect((await promoteStudents({ ...base, toSemesterId: "", enrollmentIds: ["e1"] }, admin)).ok).toBe(false)
    expect((await promoteStudents({ ...base, toSemesterId: "s1", enrollmentIds: ["e1"] }, admin)).ok).toBe(false)
  })

  it("only moves active enrollments of this program in the source semester", async () => {
    const { client, filters } = clientReturning([])
    const r = await promoteStudents(
      { ...base, enrollmentIds: ["e1", "e1", "e2"] },
      { ...admin, createSessionClient: async () => client as never },
    )
    expect(r.ok).toBe(true)
    if (r.ok) {
      expect(r.promoted).toBe(0)
      expect(r.failed).toBe(2)
      expect(r.outcomes.map((o) => o.enrollmentId)).toEqual(["e1", "e2"])
      expect(r.outcomes[0].message).toMatch(/Not an active enrollment/)
    }
    expect(filters).toEqual(
      expect.arrayContaining([
        ["program_id", "p1"],
        ["semester_id", "s1"],
        ["status", "active"],
      ]),
    )
  })
})
