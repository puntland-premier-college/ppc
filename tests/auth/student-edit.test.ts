import { readFileSync } from "node:fs"
import { join } from "node:path"

import { describe, expect, it } from "vitest"

import { parsePermissions } from "@/lib/admin/permissions"
import { runUpdateStudentDetails, splitFullName } from "@/lib/admin/student-edit"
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

describe("edit student", () => {
  it("splits a full name into first, middle and last", () => {
    expect(splitFullName("Exam Student")).toEqual({ first: "Exam", middle: "", last: "Student" })
    expect(splitFullName("Abdulqadir Ali Mohamed")).toEqual({ first: "Abdulqadir", middle: "Ali", last: "Mohamed" })
    expect(splitFullName("Single")).toEqual({ first: "Single", middle: "", last: "" })
  })

  it("needs Students manage permission", async () => {
    const fd = new FormData()
    fd.set("studentNumber", "PPC-2026-014")
    const r = await runUpdateStudentDetails(fd, {
      loadSession: async () => admin({ finance: "manage", students: "view" }),
      createSessionClient: noClient,
    })
    expect(r.ok).toBe(false)
  })

  it("rejects a bad student id before touching the database", async () => {
    const fd = new FormData()
    fd.set("studentNumber", "not-an-id")
    const r = await runUpdateStudentDetails(fd, { loadSession: async () => admin(), createSessionClient: noClient })
    expect(r).toMatchObject({ ok: false, message: "A valid student ID is required." })
  })

  it("migration checks permission, keeps email/program out and updates both tables", () => {
    const sql = readFileSync(join(process.cwd(), "supabase/migrations/20261203150000_admin_update_student_details.sql"), "utf8")
    expect(sql).toMatch(/has_admin_permission\('students', 'manage'\)/)
    expect(sql).toMatch(/update public\.profiles set/)
    expect(sql).toMatch(/update public\.admission_records set/)
    expect(sql).not.toMatch(/^\s*email\s*=/m)
    expect(sql).not.toMatch(/^\s*program_id\s*=/m)
    expect(sql).not.toMatch(/to anon/)
  })
})
