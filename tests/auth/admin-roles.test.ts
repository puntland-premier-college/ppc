import type { SupabaseClient } from "@supabase/supabase-js"
import { describe, expect, it } from "vitest"

import { allows, canOpenAdminPath, NO_PERMISSIONS, parsePermissions, sectionForPath } from "@/lib/admin/permissions"
import { runCreateStaff, runSaveRole, runSetStaffRole, validateCreateStaff } from "@/lib/admin/staff"
import type { PortalSession } from "@/lib/auth/access"
import { authorizeAdminCaller, authorizeContentManagerCaller } from "@/lib/provisioning/authorize"

const financeOfficer = parsePermissions({
  students: "view",
  finance: "manage",
  certificates: "view",
  reports: "view",
  settings: "view",
})
const superAdmin = parsePermissions(Object.fromEntries(Object.keys(NO_PERMISSIONS).map((k) => [k, "manage"])))

function session(perms?: ReturnType<typeof parsePermissions>, roles: PortalSession["roles"] = ["admin"], userId = "me"): PortalSession {
  return { userId, email: "a@ppc.test", roles, displayName: "A", initials: "A", mustChangePassword: false, ...(perms ? { adminPermissions: perms } : {}) }
}

type Call = { name: string; args: unknown }
function rpcClient(calls: Call[]) {
  return async () =>
    ({
      rpc(name: string, args: unknown) {
        calls.push({ name, args })
        return Promise.resolve({ data: "role-id", error: null })
      },
    }) as unknown as SupabaseClient
}
const fd = (o: Record<string, string>) => {
  const f = new FormData()
  for (const [k, v] of Object.entries(o)) f.set(k, v)
  return f
}
const ROLE = "11111111-1111-4111-8111-111111111111"
const USER = "22222222-2222-4222-8222-222222222222"

describe("permission helpers", () => {
  it("orders levels: manage includes view", () => {
    expect(allows("manage", "view")).toBe(true)
    expect(allows("view", "manage")).toBe(false)
    expect(allows("none", "view")).toBe(false)
    expect(allows(undefined, "view")).toBe(false)
  })

  it("ignores unknown sections and bad values", () => {
    const p = parsePermissions({ finance: "manage", payroll: "manage", exams: "admin" })
    expect(p.finance).toBe("manage")
    expect(p.exams).toBe("none")
    expect(p).not.toHaveProperty("payroll")
  })

  it("maps admin URLs to sections", () => {
    expect(sectionForPath("/admin/finance/invoices")).toBe("finance")
    expect(sectionForPath("/admin/programs/x")).toBe("academics")
    expect(sectionForPath("/admin/settings/users")).toBe("users")
    expect(sectionForPath("/admin/settings/account")).toBeNull()
    expect(sectionForPath("/admin")).toBeNull()
  })

  it("decides what a Finance Officer can open", () => {
    expect(canOpenAdminPath("/admin/finance", financeOfficer)).toBe(true)
    expect(canOpenAdminPath("/admin/students/PPC-1", financeOfficer)).toBe(true)
    expect(canOpenAdminPath("/admin/exams", financeOfficer)).toBe(false)
    expect(canOpenAdminPath("/admin/settings/users", financeOfficer)).toBe(false)
    expect(canOpenAdminPath("/admin/settings/account", financeOfficer)).toBe(true)
    expect(canOpenAdminPath("/admin/settings", financeOfficer)).toBe(true)
    expect(canOpenAdminPath("/admin/settings", NO_PERMISSIONS)).toBe(false)
  })
})

describe("admin action gate", () => {
  it("lets a section manager act and refuses view-only or no access", async () => {
    const load = async () => session(financeOfficer)
    expect((await authorizeAdminCaller(load, { section: "finance", level: "manage" })).ok).toBe(true)
    expect((await authorizeAdminCaller(load, { section: "students", level: "view" })).ok).toBe(true)
    const viewOnly = await authorizeAdminCaller(load, { section: "students", level: "manage" })
    expect(viewOnly.ok).toBe(false)
    if (!viewOnly.ok) expect(viewOnly.message).toMatch(/cannot make changes in Students/)
    expect((await authorizeAdminCaller(load, { section: "exams", level: "view" })).ok).toBe(false)
  })

  it("fails closed when permissions could not be loaded", async () => {
    const r = await authorizeAdminCaller(async () => session(NO_PERMISSIONS), { section: "finance", level: "view" })
    expect(r.ok).toBe(false)
  })

  it("still requires the admin role", async () => {
    const r = await authorizeAdminCaller(async () => session(superAdmin, ["student"]), { section: "finance", level: "view" })
    expect(r.ok).toBe(false)
  })

  it("lets instructors edit their course content but needs Courses permission for admin staff", async () => {
    expect((await authorizeContentManagerCaller(async () => session(undefined, ["instructor"]))).ok).toBe(true)
    expect((await authorizeContentManagerCaller(async () => session(financeOfficer))).ok).toBe(false)
    expect((await authorizeContentManagerCaller(async () => session(superAdmin))).ok).toBe(true)
  })
})

describe("staff and roles", () => {
  it("only Super Admins (users: manage) can save roles", async () => {
    const calls: Call[] = []
    const r = await runSaveRole(fd({ name: "Clerk", permissions: "{}" }), {
      loadSession: async () => session(financeOfficer),
      createSessionClient: rpcClient(calls),
    })
    expect(r.ok).toBe(false)
    expect(calls).toHaveLength(0)
  })

  it("refuses a custom role that manages staff and roles", async () => {
    const calls: Call[] = []
    const r = await runSaveRole(fd({ name: "Almost super", permissions: JSON.stringify({ users: "manage" }) }), {
      loadSession: async () => session(superAdmin),
      createSessionClient: rpcClient(calls),
    })
    expect(r.ok).toBe(false)
    expect(calls).toHaveLength(0)
  })

  it("saves a role with every section filled in", async () => {
    const calls: Call[] = []
    const r = await runSaveRole(fd({ name: "Exams Clerk", permissions: JSON.stringify({ exams: "manage", students: "view" }) }), {
      loadSession: async () => session(superAdmin),
      createSessionClient: rpcClient(calls),
    })
    expect(r.ok).toBe(true)
    const args = calls[0]?.args as { p_permissions: Record<string, string> }
    expect(calls[0]?.name).toBe("admin_save_role")
    expect(Object.keys(args.p_permissions)).toHaveLength(10)
    expect(args.p_permissions.exams).toBe("manage")
    expect(args.p_permissions.finance).toBe("none")
  })

  it("does not let you change your own role", async () => {
    const calls: Call[] = []
    const r = await runSetStaffRole(fd({ userId: USER, roleId: ROLE }), {
      loadSession: async () => session(superAdmin, ["admin"], USER),
      createSessionClient: rpcClient(calls),
    })
    expect(r.ok).toBe(false)
    expect(calls).toHaveLength(0)
  })

  it("validates new staff details", () => {
    const base = { fullName: "Amina Ali", email: "amina@ppc.test", phone: "", roleId: ROLE, temporaryPassword: "Welcome2026" }
    expect(validateCreateStaff(base)).toBeNull()
    expect(validateCreateStaff({ ...base, email: "nope" })).toMatch(/email/)
    expect(validateCreateStaff({ ...base, temporaryPassword: "short1" })).toMatch(/8 characters/)
    expect(validateCreateStaff({ ...base, temporaryPassword: "onlyletters" })).toMatch(/letters and numbers/)
    expect(validateCreateStaff({ ...base, roleId: "x" })).toMatch(/role/)
  })

  it("does not create accounts when the server has account creation turned off", async () => {
    const r = await runCreateStaff(
      fd({ fullName: "Amina Ali", email: "amina@ppc.test", phone: "", roleId: ROLE, temporaryPassword: "Welcome2026" }),
      {
        loadSession: async () => session(superAdmin),
        writeGate: () => ({ ok: false, message: "Account provisioning writes are not enabled on this server." }),
        createAdminClient: () => {
          throw new Error("must not be called")
        },
      },
    )
    expect(r.ok).toBe(false)
    if (!r.ok) expect(r.message).toMatch(/not enabled/)
  })
})

describe("college settings are Super Admin only", () => {
  it("refuses a custom role that can change college settings", async () => {
    const calls: Call[] = []
    const r = await runSaveRole(fd({ name: "Settings Clerk", permissions: JSON.stringify({ settings: "manage" }) }), {
      loadSession: async () => session(superAdmin),
      createSessionClient: rpcClient(calls),
    })
    expect(r.ok).toBe(false)
    if (!r.ok) expect(r.message).toMatch(/college settings/)
    expect(calls).toHaveLength(0)
  })
})
