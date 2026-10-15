import { safeNextPath } from "@/lib/auth/redirect"

/** Roles stored in public.user_roles. A person may hold more than one. */
export const APP_ROLES = ["student", "instructor", "admin"] as const

export type AppRole = (typeof APP_ROLES)[number]

export const PORTAL_PATH: Record<AppRole, "/student" | "/instructor" | "/admin"> = {
  student: "/student",
  instructor: "/instructor",
  admin: "/admin",
}

/**
 * Where to send someone who is signed in but opened the wrong portal.
 * This order does not grant extra access. It only picks a portal the user already holds.
 */
const LANDING_ORDER: readonly AppRole[] = ["admin", "instructor", "student"]

export const REQUEST_PATH_HEADER = "x-ppc-pathname"

export const UNAUTHORIZED_LOGIN = "/login?error=unauthorized"

export function normalizeRoles(input: readonly string[]): AppRole[] {
  const present = new Set<AppRole>()
  for (const value of input) {
    if (isAppRole(value)) present.add(value)
  }
  return LANDING_ORDER.filter((role) => present.has(role))
}

export function isAppRole(value: string): value is AppRole {
  return (APP_ROLES as readonly string[]).includes(value)
}

export function portalFromPath(path: string): AppRole | null {
  const pathname = path.split("?")[0]?.split("#")[0] ?? ""
  if (pathname === "/student" || pathname.startsWith("/student/")) return "student"
  if (pathname === "/instructor" || pathname.startsWith("/instructor/")) return "instructor"
  if (pathname === "/admin" || pathname.startsWith("/admin/")) return "admin"
  return null
}

export type PortalAccess =
  | { allow: true }
  | { allow: false; redirectTo: string }

/**
 * Each role opens only its own portal. Admin does not imply student or instructor.
 * A person with several roles may open each matching portal.
 */
export function decidePortalAccess(roles: readonly string[], portal: AppRole): PortalAccess {
  const normalized = normalizeRoles(roles)
  if (normalized.includes(portal)) return { allow: true }
  return { allow: false, redirectTo: landingPath(normalized) }
}

/** Portal to open after a denied request, or the unauthorized login URL when no role is held. */
export function landingPath(roles: readonly string[]): string {
  const normalized = normalizeRoles(roles)
  const home = LANDING_ORDER.find((role) => normalized.includes(role))
  return home ? PORTAL_PATH[home] : UNAUTHORIZED_LOGIN
}

/**
 * Link for someone who is already signed in.
 * Returns null when they have no portal role, so login does not send them in a circle.
 */
export function continueTarget(roles: readonly string[], requested: string): string | null {
  const normalized = normalizeRoles(roles)
  if (normalized.length === 0) return null
  const portal = portalFromPath(requested)
  if (portal && normalized.includes(portal)) return requested.split("#")[0] || requested
  return landingPath(normalized)
}

export function loginRedirect(pathname: string | null | undefined): string {
  const next = safeNextPath(pathname)
  return `/login?next=${encodeURIComponent(next)}`
}

export function displayInitials(name: string): string {
  const parts = name
    .trim()
    .split(/\s+/)
    .filter((part) => part.length > 0)
  if (parts.length === 0) return "PPC"
  const first = parts[0]?.[0] ?? ""
  const second = parts.length > 1 ? (parts[1]?.[0] ?? "") : (parts[0]?.[1] ?? "")
  return `${first}${second}`.toUpperCase()
}
