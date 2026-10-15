import { getPortalSession, type PortalSession } from "@/lib/auth/access"

export type AdminActor = {
  userId: string
  email: string | null
}

export type AuthorizeAdminResult =
  | { ok: true; actor: AdminActor }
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
