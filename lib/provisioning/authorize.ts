import { getPortalSession, type PortalSession } from "@/lib/auth/access"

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
