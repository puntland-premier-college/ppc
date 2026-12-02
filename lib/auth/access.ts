import { cache } from "react"
import { headers } from "next/headers"
import { redirect } from "next/navigation"

import { readPublicSupabaseEnv } from "@/lib/auth/env"
import {
  decidePortalAccess,
  displayInitials,
  loginRedirect,
  normalizeRoles,
  REQUEST_PATH_HEADER,
  type AppRole,
} from "@/lib/auth/roles"
import { createClient } from "@/lib/supabase/server"

export type PortalSession = {
  userId: string
  email: string | null
  roles: AppRole[]
  displayName: string
  initials: string
  /** Server-trusted flag from profiles.must_change_password. */
  mustChangePassword: boolean
}

/**
 * Verified session plus roles from is_student / is_instructor / is_admin.
 * Those helpers read user_roles. Editable user metadata is ignored.
 * A helper error omits that role (fail closed).
 */
export const getPortalSession = cache(async (): Promise<PortalSession | null> => {
  if (!readPublicSupabaseEnv().ok) return null
  try {
    const supabase = await createClient()
    const { data, error } = await supabase.auth.getClaims()
    if (error || !data?.claims?.sub) return null

    const userId = data.claims.sub
    const email = typeof data.claims.email === "string" ? data.claims.email : null
    const [student, instructor, admin] = await Promise.all([
      supabase.rpc("is_student"),
      supabase.rpc("is_instructor"),
      supabase.rpc("is_admin"),
    ])

    const roles = normalizeRoles([
      student.error || student.data !== true ? "" : "student",
      instructor.error || instructor.data !== true ? "" : "instructor",
      admin.error || admin.data !== true ? "" : "admin",
    ])

    let displayName = email ?? "Signed-in user"
    let mustChangePassword = false
    // Prefer extended select; fall back if migration not yet applied.
    let profile = await supabase
      .from("profiles")
      .select("full_name, must_change_password")
      .eq("id", userId)
      .maybeSingle()
    if (profile.error) {
      profile = await supabase
        .from("profiles")
        .select("full_name")
        .eq("id", userId)
        .maybeSingle()
    }
    const fullName = profile.data?.full_name
    if (!profile.error && typeof fullName === "string" && fullName.trim()) {
      displayName = fullName.trim()
    }
    if (
      !profile.error &&
      profile.data &&
      (profile.data as { must_change_password?: boolean }).must_change_password === true
    ) {
      mustChangePassword = true
    }

    return {
      userId,
      email,
      roles,
      displayName,
      initials: displayInitials(displayName),
      mustChangePassword,
    }
  } catch {
    return null
  }
})

/** Server gate for one portal. Anonymous users go to login. The wrong role goes to a portal they hold, or login. */
export async function requirePortal(portal: AppRole): Promise<PortalSession> {
  const session = await getPortalSession()
  if (!session) {
    const headerStore = await headers()
    redirect(loginRedirect(headerStore.get(REQUEST_PATH_HEADER)))
  }

  const decision = decidePortalAccess(session.roles, portal)
  if (!decision.allow) redirect(decision.redirectTo)

  // Students and instructors with a server-side first-login flag cannot enter
  // their portal until they update their password. Admins are unaffected.
  // Only accounts created by the registration wizards get the flag.
  if (
    (portal === "student" || portal === "instructor") &&
    session.mustChangePassword &&
    session.roles.includes(portal)
  ) {
    redirect("/auth/update-password?reason=first-login")
  }

  return session
}
