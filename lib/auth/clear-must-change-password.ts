/**
 * Server-only: clear profiles.must_change_password after a verified Auth
 * password update. Uses the privileged client — never callable from the browser
 * and never exposed as an authenticated RPC.
 */

import { createPrivilegedClient } from "@/lib/supabase/admin"

export type ClearMustChangePasswordResult =
  | { ok: true }
  | { ok: false; message: string }

/**
 * Clears the first-login flag for a specific user id.
 * Call only after supabase.auth.updateUser({ password }) succeeded for that user.
 */
export async function clearMustChangePasswordForUser(
  userId: string,
): Promise<ClearMustChangePasswordResult> {
  const id = userId.trim()
  if (!id) {
    return { ok: false, message: "User id is required." }
  }

  let admin
  try {
    admin = createPrivilegedClient()
  } catch (error) {
    return {
      ok: false,
      message:
        error instanceof Error
          ? error.message
          : "Privileged Supabase client is not configured.",
    }
  }

  const { error } = await admin
    .from("profiles")
    .update({ must_change_password: false })
    .eq("id", id)
    .eq("must_change_password", true)

  if (error) {
    return {
      ok: false,
      message: "Could not clear the first-login password requirement.",
    }
  }

  return { ok: true }
}
