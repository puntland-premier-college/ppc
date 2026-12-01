"use server"

import { headers } from "next/headers"
import { redirect } from "next/navigation"

import { PUBLIC_SUPABASE_ENV_ERROR, readPublicSupabaseEnv } from "@/lib/auth/env"
import { passwordResetErrorMessage, passwordUpdateErrorMessage } from "@/lib/auth/errors"
import { DEFAULT_AUTH_REDIRECT, publicOriginFromHeaders } from "@/lib/auth/redirect"
import { createClient } from "@/lib/supabase/server"

export type AuthActionState = { error?: string; message?: string }

export async function requestPasswordReset(_prev: AuthActionState, formData: FormData): Promise<AuthActionState> {
  const email = String(formData.get("email") ?? "").trim()
  if (!email) return { error: "Enter your email address." }
  if (!readPublicSupabaseEnv().ok) return { error: PUBLIC_SUPABASE_ENV_ERROR }

  const origin = publicOriginFromHeaders(await headers())
  if (!origin) return { error: "Password reset is unavailable from this address." }

  const supabase = await createClient()
  const redirectTo = `${origin}/auth/callback?next=${encodeURIComponent("/auth/update-password")}`
  const { error } = await supabase.auth.resetPasswordForEmail(email, { redirectTo })
  if (error) return { error: passwordResetErrorMessage(error.code) }
  return { message: "If an account exists for that email, a reset link is on its way." }
}

export async function updatePassword(_prev: AuthActionState, formData: FormData): Promise<AuthActionState> {
  const password = String(formData.get("password") ?? "")
  const confirm = String(formData.get("confirm") ?? "")
  if (password.length < 8) return { error: "Use at least 8 characters." }
  if (password !== confirm) return { error: "The passwords do not match." }
  if (!readPublicSupabaseEnv().ok) return { error: PUBLIC_SUPABASE_ENV_ERROR }

  const supabase = await createClient()
  const { data, error: claimsError } = await supabase.auth.getClaims()
  if (claimsError || !data?.claims) {
    return { error: "This reset link has expired. Request a new one." }
  }

  const userId =
    typeof data.claims.sub === "string" ? data.claims.sub.trim() : ""
  if (!userId) {
    return { error: "This reset link has expired. Request a new one." }
  }

  const { error } = await supabase.auth.updateUser({ password })
  if (error) return { error: passwordUpdateErrorMessage(error.code) }

  // Password Auth update succeeded. Clear the server-side first-login flag via
  // privileged client only — authenticated clients/RPCs cannot clear it.
  const { clearMustChangePasswordForUser } = await import(
    "@/lib/auth/clear-must-change-password"
  )
  const cleared = await clearMustChangePasswordForUser(userId)
  if (!cleared.ok) {
    // Password is updated; portal may remain gated until an operator clears the flag.
    return {
      error:
        "Password updated, but the first-login unlock could not be completed. Contact an administrator.",
    }
  }

  redirect(DEFAULT_AUTH_REDIRECT)
}

export async function signOut(): Promise<void> {
  if (readPublicSupabaseEnv().ok) {
    const supabase = await createClient()
    await supabase.auth.signOut()
  }
  redirect("/login")
}
