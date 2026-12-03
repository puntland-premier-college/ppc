/**
 * Admin staff permissions (client-safe). The database is the source of truth
 * (admin_roles / admin_staff, my_admin_permissions()); this file only describes the
 * sections and checks a level that the session already carries.
 */

export type AdminSection =
  | "students"
  | "instructors"
  | "academics"
  | "courses"
  | "exams"
  | "finance"
  | "certificates"
  | "reports"
  | "settings"
  | "users"

export type PermissionLevel = "none" | "view" | "manage"

export type AdminPermissions = Record<AdminSection, PermissionLevel>

export const ADMIN_SECTIONS: Array<{ key: AdminSection; label: string; hint: string }> = [
  { key: "students", label: "Students", hint: "Registration, profiles, enrollment, archive" },
  { key: "instructors", label: "Instructors", hint: "Registration, profiles, archive" },
  { key: "academics", label: "Academic structure", hint: "Faculties, departments, programs, years, semesters" },
  { key: "courses", label: "Courses", hint: "Courses, instructors on courses, lesson content" },
  { key: "exams", label: "Exams & results", hint: "Exams, marking, publishing results" },
  { key: "finance", label: "Finance", hint: "Fees, invoices, payments, receipts, scholarships" },
  { key: "certificates", label: "Certificates", hint: "Issue, print and revoke certificates" },
  { key: "reports", label: "Reports", hint: "Read-only reports" },
  { key: "settings", label: "College settings", hint: "College details, payment methods, certificates (only Super Admin can change)" },
  { key: "users", label: "Staff & roles", hint: "Admin users and their roles (only Super Admin can change)" },
]

export const NO_PERMISSIONS: AdminPermissions = {
  students: "none",
  instructors: "none",
  academics: "none",
  courses: "none",
  exams: "none",
  finance: "none",
  certificates: "none",
  reports: "none",
  settings: "none",
  users: "none",
}

export function parsePermissions(raw: unknown): AdminPermissions {
  const out: AdminPermissions = { ...NO_PERMISSIONS }
  if (!raw || typeof raw !== "object") return out
  for (const s of ADMIN_SECTIONS) {
    const v = (raw as Record<string, unknown>)[s.key]
    out[s.key] = v === "manage" || v === "view" ? v : "none"
  }
  return out
}

export function allows(level: PermissionLevel | undefined, need: PermissionLevel): boolean {
  if (need === "none") return true
  if (level === "manage") return true
  return level === "view" && need === "view"
}

export const LEVEL_LABEL: Record<PermissionLevel, string> = {
  none: "No access",
  view: "View only",
  manage: "View & change",
}

/**
 * Which section an admin URL belongs to. null = open to every admin
 * (overview, own account). Order matters: more specific prefixes first.
 */
const PATH_SECTIONS: Array<[string, AdminSection | null]> = [
  ["/admin/settings/account", null],
  ["/admin/settings/users", "users"],
  ["/admin/settings/roles", "users"],
  ["/admin/settings", "settings"],
  ["/admin/students", "students"],
  ["/admin/enrollments", "students"],
  ["/admin/instructors", "instructors"],
  ["/admin/attendance", "students"],
  ["/admin/academics", "academics"],
  ["/admin/academic", "academics"],
  ["/admin/programs", "academics"],
  ["/admin/courses", "courses"],
  ["/admin/exams", "exams"],
  ["/admin/finance", "finance"],
  ["/admin/certificates", "certificates"],
  ["/admin/reports", "reports"],
]

export function sectionForPath(pathname: string): AdminSection | null {
  for (const [prefix, section] of PATH_SECTIONS) {
    if (pathname === prefix || pathname.startsWith(`${prefix}/`)) return section
  }
  return null
}

/** True when the admin may open this URL (needs at least "view" on its section). */
export function canOpenAdminPath(pathname: string, permissions: AdminPermissions | undefined): boolean {
  // The Settings entry itself is useful to anyone who can see college settings or staff.
  if (pathname === "/admin/settings" && permissions) {
    return allows(permissions.settings, "view") || allows(permissions.users, "view")
  }
  const section = sectionForPath(pathname)
  if (!section) return true
  // Sessions built without permissions (older tests / fixtures) are not restricted here;
  // getPortalSession always sets them for real requests and fails closed.
  if (!permissions) return true
  // Settings sub-pages for college data need "settings"; the account page is open (above).
  return allows(permissions[section], "view")
}
