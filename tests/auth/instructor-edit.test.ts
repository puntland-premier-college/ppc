import { readFileSync } from "node:fs"
import { join } from "node:path"

import { describe, expect, it } from "vitest"

import { runUpdateInstructorDetails } from "@/lib/admin/instructor-edit"
import { parsePermissions } from "@/lib/admin/permissions"
import type { PortalSession } from "@/lib/auth/access"

const admin = (perms?: Record<string, string>): PortalSession => ({
  userId: "a",
  email: "a@ppc.test",
  roles: ["admin"],
  displayName: "A",
  initials: "A",
  mustChangePassword: false,
  ...(perms ? { adminPermissions: parsePermissions(perms) } : {}),
})
const noClient = async () => {
  throw new Error("must not be called")
}

describe("edit instructor", () => {
  it("needs Instructors manage permission", async () => {
    const fd = new FormData()
    fd.set("instructorNumber", "INS-2026-001")
    const r = await runUpdateInstructorDetails(fd, {
      loadSession: async () => admin({ students: "manage", instructors: "view" }),
      createSessionClient: noClient,
    })
    expect(r.ok).toBe(false)
  })

  it("rejects a bad instructor id before touching the database", async () => {
    const fd = new FormData()
    fd.set("instructorNumber", "PPC-2026-001")
    const r = await runUpdateInstructorDetails(fd, { loadSession: async () => admin(), createSessionClient: noClient })
    expect(r).toMatchObject({ ok: false, message: "A valid instructor ID is required." })
  })

  it("migration is permission-guarded and leaves email, number and status alone", () => {
    const sql = readFileSync(join(process.cwd(), "supabase/migrations/20261203160000_admin_update_instructor_details.sql"), "utf8")
    expect(sql).toMatch(/has_admin_permission\('instructors', 'manage'\)/)
    expect(sql).toMatch(/security definer/)
    expect(sql).toMatch(/set search_path = public, pg_temp/)
    expect(sql).toMatch(/dp\.faculty_id = v_faculty/)
    expect(sql).not.toMatch(/^\s*email\s*=/m)
    expect(sql).not.toMatch(/^\s*instructor_number\s*=/m)
    expect(sql).not.toMatch(/^\s*status\s*=/m)
    expect(sql).not.toMatch(/to anon/)
  })
})
