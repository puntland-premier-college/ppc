import { readFileSync } from "node:fs"
import { join } from "node:path"

import { describe, expect, it } from "vitest"

import { parsePermissions } from "@/lib/admin/permissions"
import { listOnlineApplications, runReviewApplication } from "@/lib/admin/online-applications"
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
const ID = "11111111-1111-4111-8111-111111111111"

describe("online applications (staff side)", () => {
  it("needs Students view to list and Students manage to decide", async () => {
    const list = await listOnlineApplications("new", "", { loadSession: async () => admin({ finance: "manage" }), createSessionClient: noClient })
    expect(list.ok).toBe(false)
    const fd = new FormData()
    fd.set("id", ID)
    fd.set("action", "start")
    const r = await runReviewApplication(fd, { loadSession: async () => admin({ students: "view" }), createSessionClient: noClient })
    expect(r.ok).toBe(false)
  })

  it("requires a reason to reject", async () => {
    const fd = new FormData()
    fd.set("id", ID)
    fd.set("action", "reject")
    fd.set("note", "")
    const r = await runReviewApplication(fd, { loadSession: async () => admin(), createSessionClient: noClient })
    expect(r).toEqual({ ok: false, message: "Write a short reason for rejecting this application." })
  })

  it("migration gives anonymous visitors functions only, never table access", () => {
    const sql = readFileSync(join(process.cwd(), "supabase/migrations/20261204100000_online_admission_applications.sql"), "utf8")
    expect(sql).not.toMatch(/grant\s+(select|insert|update|delete)[^;]*\bto\s+anon/i)
    expect(sql).toMatch(/grant execute on function public\.submit_online_application\(jsonb\) to anon/)
    expect(sql).toMatch(/security definer/)
    expect(sql).toMatch(/rate_limited/)
    expect(sql).toMatch(/created_at > now\(\) - interval '2 hours'/)
    expect(sql).toMatch(/'transcript'/)
  })
})
