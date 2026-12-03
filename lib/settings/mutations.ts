/**
 * Settings writes. College-wide sections go through the admin-only RPC
 * admin_update_setting (which also records history). "My account" updates the
 * caller's own profile and password.
 */

import { createClient as createPlainClient, type SupabaseClient } from "@supabase/supabase-js"

import { readPublicSupabaseEnv } from "@/lib/auth/env"
import { getPortalSession } from "@/lib/auth/access"
import { authorizeAdminCaller, type SessionLoader } from "@/lib/provisioning/authorize"
import {
  normalizeCertificates,
  normalizeCollege,
  normalizePayments,
  type Normalized,
  type SettingsKey,
} from "@/lib/settings/schema"
import { createClient } from "@/lib/supabase/server"

export type SettingsResult = { ok: true; message: string } | { ok: false; message: string }

export type SettingsDeps = {
  loadSession?: SessionLoader
  createSessionClient?: () => Promise<SupabaseClient>
  /** Checks the current password without touching the signed-in session. */
  verifyPassword?: (email: string, password: string) => Promise<boolean>
}

const NORMALIZERS: Record<SettingsKey, (input: unknown) => Normalized<unknown>> = {
  college: normalizeCollege,
  payments: normalizePayments,
  certificates: normalizeCertificates,
}

const SAVED: Record<SettingsKey, string> = {
  college: "College details saved.",
  payments: "Payment methods saved. Students see the changes on their Finance page.",
  certificates: "Certificate settings saved. They apply to every certificate, including ones already issued.",
}

export async function runSaveSettings(key: SettingsKey, payloadJson: string, deps: SettingsDeps = {}): Promise<SettingsResult> {
  const authz = await authorizeAdminCaller(deps.loadSession, { section: "settings", level: "manage" })
  if (!authz.ok) return { ok: false, message: authz.message }
  if (!(key in NORMALIZERS)) return { ok: false, message: "Unknown settings section." }

  let parsed: unknown
  try {
    parsed = JSON.parse(payloadJson)
  } catch {
    return { ok: false, message: "The form could not be read. Refresh the page and try again." }
  }
  const normalized = NORMALIZERS[key](parsed)
  if (!normalized.ok) return { ok: false, message: normalized.message }

  try {
    const supabase = await (deps.createSessionClient ?? createClient)()
    const { error } = await supabase.rpc("admin_update_setting", { p_key: key, p_value: normalized.value })
    if (error) {
      if (error.code === "42501") return { ok: false, message: "Admin access required." }
      return { ok: false, message: "Settings could not be saved. Please try again." }
    }
    return { ok: true, message: SAVED[key] }
  } catch {
    return { ok: false, message: "Settings could not be saved. Please try again." }
  }
}

const PHONE = /^\+?[0-9 ()-]{6,20}$/

export async function runUpdateMyProfile(formData: FormData, deps: SettingsDeps = {}): Promise<SettingsResult> {
  const session = await (deps.loadSession ?? getPortalSession)()
  if (!session) return { ok: false, message: "Your session has expired. Sign in again." }
  const fullName = String(formData.get("fullName") ?? "").trim()
  const phone = String(formData.get("phone") ?? "").trim()
  if (fullName.length < 3) return { ok: false, message: "Enter your full name." }
  if (fullName.length > 120) return { ok: false, message: "Name is too long." }
  if (phone && !PHONE.test(phone)) return { ok: false, message: "Enter a valid phone number, e.g. +252 90 7000000." }
  try {
    const supabase = await (deps.createSessionClient ?? createClient)()
    const { data, error } = await supabase
      .from("profiles")
      .update({ full_name: fullName, phone: phone || null })
      .eq("id", session.userId)
      .select("id")
    if (error || !data?.length) return { ok: false, message: "Your profile could not be saved." }
    return { ok: true, message: "Your profile was updated." }
  } catch {
    return { ok: false, message: "Your profile could not be saved." }
  }
}

async function defaultVerifyPassword(email: string, password: string): Promise<boolean> {
  const env = readPublicSupabaseEnv()
  if (!env.ok) return false
  // A throwaway client: checks the password without replacing the browser session cookies.
  const client = createPlainClient(env.url, env.publishableKey, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
  })
  const { error } = await client.auth.signInWithPassword({ email, password })
  if (!error) await client.auth.signOut({ scope: "local" }).catch(() => undefined)
  return !error
}

export async function runChangeMyPassword(formData: FormData, deps: SettingsDeps = {}): Promise<SettingsResult> {
  const session = await (deps.loadSession ?? getPortalSession)()
  if (!session) return { ok: false, message: "Your session has expired. Sign in again." }
  const current = String(formData.get("currentPassword") ?? "")
  const next = String(formData.get("newPassword") ?? "")
  const confirm = String(formData.get("confirmPassword") ?? "")
  if (!current) return { ok: false, message: "Enter your current password." }
  if (next.length < 8) return { ok: false, message: "The new password must have at least 8 characters." }
  if (!/[A-Za-z]/.test(next) || !/[0-9]/.test(next)) {
    return { ok: false, message: "Use both letters and numbers in the new password." }
  }
  if (next !== confirm) return { ok: false, message: "The new passwords do not match." }
  if (next === current) return { ok: false, message: "Choose a password different from the current one." }

  if (!session.email) return { ok: false, message: "Your account has no email address, so the password cannot be checked." }
  const verified = await (deps.verifyPassword ?? defaultVerifyPassword)(session.email, current)
  if (!verified) return { ok: false, message: "Your current password is not correct." }

  try {
    const supabase = await (deps.createSessionClient ?? createClient)()
    const { error } = await supabase.auth.updateUser({ password: next })
    if (error) return { ok: false, message: "The password could not be changed. Try a stronger password." }
    return { ok: true, message: "Your password was changed. Use the new password next time you sign in." }
  } catch {
    return { ok: false, message: "The password could not be changed." }
  }
}
