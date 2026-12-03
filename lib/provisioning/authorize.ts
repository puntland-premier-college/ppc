import { allows, ADMIN_SECTIONS, type AdminSection, type PermissionLevel } from "@/lib/admin/permissions"
import { getPortalSession, type PortalSession } from "@/lib/auth/access"

/** Section and level an admin action needs (see lib/admin/permissions.ts). */
export type AdminNeed = { section: AdminSection; level: Exclude<PermissionLevel, "none"> }

function deniedMessage(need: AdminNeed): string {
  const label = ADMIN_SECTIONS.find((s) => s.key === need.section)?.label ?? need.section
  return need.level === "manage"
    ? `Your role cannot make changes in ${label}. Ask a Super Admin if you need this.`
    : `Your role has no access to ${label}.`
}

/** True when the session may do `need`. Sessions without permissions (test fixtures) are not restricted. */
export function sessionAllows(session: PortalSession, need: AdminNeed): boolean {
  if (!session.adminPermissions) return true
  return allows(session.adminPermissions[need.section], need.level)
}

export type AdminActor = {
  userId: string
  email: string | null
}

export type AuthorizeAdminResult =
  | { ok: true; actor: AdminActor }
  | { ok: false; code: "forbidden"; message: string }

export type ContentManagerActor = {
  userId: string
  email: string | null
  roles: PortalSession["roles"]
}

export type AuthorizeContentManagerResult =
  | { ok: true; actor: ContentManagerActor }
  | { ok: false; code: "forbidden"; message: string }

export type SessionLoader = () => Promise<PortalSession | null>

/**
 * Server-side admin gate for privileged provisioning.
 *
 * Uses the verified portal session (Auth claims + is_admin RPC via getPortalSession).
 * Never trusts a role or user id supplied by the browser as proof of admin access.
 */
export async function authorizeAdminCaller(
  loadSession: SessionLoader = getPortalSession,
  need?: AdminNeed,
): Promise<AuthorizeAdminResult> {
  const session = await loadSession()
  if (!session) {
    return {
      ok: false,
      code: "forbidden",
      message: "Authentication required.",
    }
  }

  if (!session.roles.includes("admin")) {
    return {
      ok: false,
      code: "forbidden",
      message: "Admin access required.",
    }
  }

  if (need && !sessionAllows(session, need)) {
    return { ok: false, code: "forbidden", message: deniedMessage(need) }
  }

  return {
    ok: true,
    actor: {
      userId: session.userId,
      email: session.email,
    },
  }
}

/**
 * Server-side gate for course learning-content writes (modules / lessons / materials).
 * Allows admin or instructor; RLS still enforces assigned-course scope for instructors.
 */
export async function authorizeContentManagerCaller(
  loadSession: SessionLoader = getPortalSession,
): Promise<AuthorizeContentManagerResult> {
  const session = await loadSession()
  if (!session) {
    return {
      ok: false,
      code: "forbidden",
      message: "Authentication required.",
    }
  }

  const canManage =
    session.roles.includes("admin") || session.roles.includes("instructor")
  if (!canManage) {
    return {
      ok: false,
      code: "forbidden",
      message: "Admin or instructor access required.",
    }
  }
  // Admin staff (who are not also instructors) need permission to change courses.
  const need: AdminNeed = { section: "courses", level: "manage" }
  if (!session.roles.includes("instructor") && !sessionAllows(session, need)) {
    return { ok: false, code: "forbidden", message: deniedMessage(need) }
  }

  return {
    ok: true,
    actor: {
      userId: session.userId,
      email: session.email,
      roles: session.roles,
    },
  }
}

export type StudentActor = {
  userId: string
  email: string | null
}

export type AuthorizeStudentResult =
  | { ok: true; actor: StudentActor }
  | { ok: false; code: "forbidden"; message: string }

export type InstructorActor = {
  userId: string
  email: string | null
}

export type AuthorizeInstructorResult =
  | { ok: true; actor: InstructorActor }
  | { ok: false; code: "forbidden"; message: string }

/**
 * Server-side gate for instructor assignment management.
 * RLS still enforces offering-scoped manage/view checks.
 */
export async function authorizeInstructorCaller(
  loadSession: SessionLoader = getPortalSession,
): Promise<AuthorizeInstructorResult> {
  const session = await loadSession()
  if (!session) {
    return {
      ok: false,
      code: "forbidden",
      message: "Authentication required.",
    }
  }

  if (!session.roles.includes("instructor") && !session.roles.includes("admin")) {
    return {
      ok: false,
      code: "forbidden",
      message: "Instructor access required.",
    }
  }

  return {
    ok: true,
    actor: {
      userId: session.userId,
      email: session.email,
    },
  }
}

/**
 * Server-side gate for student lesson-progress writes.
 * RLS still enforces own-row + enrolled published-lesson scope.
 */
export async function authorizeStudentCaller(
  loadSession: SessionLoader = getPortalSession,
): Promise<AuthorizeStudentResult> {
  const session = await loadSession()
  if (!session) {
    return {
      ok: false,
      code: "forbidden",
      message: "Authentication required.",
    }
  }

  if (!session.roles.includes("student")) {
    return {
      ok: false,
      code: "forbidden",
      message: "Student access required.",
    }
  }

  return {
    ok: true,
    actor: {
      userId: session.userId,
      email: session.email,
    },
  }
}
