import { readFileSync } from "node:fs"
import { join } from "node:path"

import { describe, expect, it } from "vitest"

import {
  continueTarget,
  decidePortalAccess,
  displayInitials,
  landingPath,
  loginRedirect,
  normalizeRoles,
  portalFromPath,
  UNAUTHORIZED_LOGIN,
} from "../../lib/auth/roles"

describe("portal role policy", () => {
  it("lets each role open only its own portal", () => {
    expect(decidePortalAccess(["student"], "student")).toEqual({ allow: true })
    expect(decidePortalAccess(["instructor"], "instructor")).toEqual({ allow: true })
    expect(decidePortalAccess(["admin"], "admin")).toEqual({ allow: true })

    expect(decidePortalAccess(["student"], "instructor").allow).toBe(false)
    expect(decidePortalAccess(["student"], "admin").allow).toBe(false)
    expect(decidePortalAccess(["instructor"], "student").allow).toBe(false)
    expect(decidePortalAccess(["instructor"], "admin").allow).toBe(false)
    expect(decidePortalAccess(["admin"], "student").allow).toBe(false)
    expect(decidePortalAccess(["admin"], "instructor").allow).toBe(false)
  })

  it("allows every portal a person actually holds", () => {
    const roles = ["student", "instructor"]
    expect(decidePortalAccess(roles, "student")).toEqual({ allow: true })
    expect(decidePortalAccess(roles, "instructor")).toEqual({ allow: true })
    expect(decidePortalAccess(roles, "admin")).toEqual({ allow: false, redirectTo: "/instructor" })
  })

  it("sends a denied user to a portal they hold, without treating admin as every role", () => {
    expect(landingPath(["student"])).toBe("/student")
    expect(landingPath(["instructor", "student"])).toBe("/instructor")
    expect(landingPath(["admin", "student"])).toBe("/admin")
    expect(decidePortalAccess(["admin"], "student")).toEqual({ allow: false, redirectTo: "/admin" })
  })

  it("sends a signed-in user with no role back to login instead of looping through portals", () => {
    expect(landingPath([])).toBe(UNAUTHORIZED_LOGIN)
    expect(decidePortalAccess(["visitor"], "student")).toEqual({ allow: false, redirectTo: UNAUTHORIZED_LOGIN })
    expect(continueTarget([], "/student")).toBeNull()
    expect(continueTarget(["not-a-role"], "/admin")).toBeNull()
  })

  it("keeps a safe continue link on the portal the user may open", () => {
    expect(continueTarget(["student"], "/student/programs")).toBe("/student/programs")
    expect(continueTarget(["instructor"], "/student")).toBe("/instructor")
    expect(continueTarget(["admin", "instructor"], "/instructor/courses")).toBe("/instructor/courses")
  })

  it("ignores unknown role strings and does not invent access from labels", () => {
    expect(normalizeRoles(["Student", "admin", "user_metadata", ""])).toEqual(["admin"])
    expect(portalFromPath("/student/profile")).toBe("student")
    expect(portalFromPath("/students")).toBeNull()
    expect(portalFromPath("/login")).toBeNull()
  })

  it("sends anonymous visitors to login with an internal return path", () => {
    expect(loginRedirect("/admin/students")).toBe("/login?next=%2Fadmin%2Fstudents")
    expect(loginRedirect("https://evil.example")).toBe("/login?next=%2Fstudent")
    expect(loginRedirect("//evil.example")).toBe("/login?next=%2Fstudent")
  })

  it("builds initials from the verified display name", () => {
    expect(displayInitials("Amina Hassan")).toBe("AH")
    expect(displayInitials("ppc")).toBe("PP")
    expect(displayInitials("   ")).toBe("PPC")
  })
})

describe("role protection source", () => {
  const root = process.cwd()

  it("does not use the service-role key or user metadata for portal access", () => {
    for (const file of ["lib/auth/access.ts", "lib/auth/roles.ts", "app/student/layout.tsx", "app/instructor/layout.tsx", "app/admin/layout.tsx"]) {
      const text = readFileSync(join(root, file), "utf8")
      expect(text, file).not.toContain("SUPABASE_SERVICE_ROLE_KEY")
      expect(text, file).not.toContain("user_metadata")
      expect(text, file).not.toContain("currentStudent")
      expect(text, file).not.toContain("currentInstructor")
    }
  })

  it("keeps session refresh on getClaims in the proxy", () => {
    const text = readFileSync(join(root, "lib/supabase/proxy.ts"), "utf8")
    expect(text).toContain("auth.getClaims()")
    expect(text).not.toContain("NextResponse.redirect")
  })
})
