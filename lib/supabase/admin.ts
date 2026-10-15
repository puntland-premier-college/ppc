/**
 * Server-only privileged Supabase client (service role).
 *
 * Never import this module from Client Components, `lib/supabase/client.ts`,
 * or any browser bundle entry. The service-role key must never appear in
 * NEXT_PUBLIC_* variables, logs, or error messages.
 */

import { createClient, type SupabaseClient } from "@supabase/supabase-js"

import { resolveSupabaseTarget } from "@/lib/auth/supabase-target"

export const PRIVILEGED_CLIENT_BROWSER_ERROR =
  "Privileged Supabase client is server-only and cannot run in the browser."

export const PRIVILEGED_ENV_ERROR =
  "Privileged Supabase access is not configured. Set LOCAL_SUPABASE_SERVICE_ROLE_KEY or CLOUD_SUPABASE_SERVICE_ROLE_KEY for the selected PPC_SUPABASE_ENV."

export type PrivilegedSupabaseEnv =
  | { ok: true; url: string; serviceRoleKey: string }
  | { ok: false; message: string }

/** Guard: privileged code paths must never execute in a browser runtime. */
export function assertServerOnlyRuntime(): void {
  if (typeof window !== "undefined") {
    throw new Error(PRIVILEGED_CLIENT_BROWSER_ERROR)
  }
}

/**
 * Trim and strip one matching pair of surrounding quotes.
 * Does not log the value.
 */
export function sanitizeSecretEnvValue(raw: string): string {
  let value = raw.trim()
  if (
    (value.startsWith('"') && value.endsWith('"') && value.length >= 2) ||
    (value.startsWith("'") && value.endsWith("'") && value.length >= 2)
  ) {
    value = value.slice(1, -1).trim()
  }
  return value
}

function decodeJwtPayloadJson(token: string): unknown {
  const parts = token.split(".")
  if (parts.length !== 3 || parts.some((part) => part.length === 0)) {
    throw new Error(
      "Service-role key must be a 3-segment JWT with role \"service_role\".",
    )
  }

  const payloadSegment = parts[1]
  const padded =
    payloadSegment + "=".repeat((4 - (payloadSegment.length % 4)) % 4)
  const json = Buffer.from(
    padded.replace(/-/g, "+").replace(/_/g, "/"),
    "base64",
  ).toString("utf8")

  try {
    return JSON.parse(json) as unknown
  } catch {
    throw new Error("Service-role JWT payload is not valid JSON.")
  }
}

/**
 * Validate JWT shape and payload role without logging the token or claims.
 */
export function assertServiceRoleJwtShape(token: string): void {
  const payload = decodeJwtPayloadJson(token)
  if (
    typeof payload !== "object" ||
    payload === null ||
    !("role" in payload) ||
    (payload as { role?: unknown }).role !== "service_role"
  ) {
    throw new Error(
      'Service-role JWT must include role "service_role".',
    )
  }
}

/**
 * Reads service-role configuration for the selected PPC_SUPABASE_ENV target.
 * Optional `env` is for unit tests only. Never returns or logs the key on failure.
 */
export function readPrivilegedSupabaseEnv(
  env: NodeJS.ProcessEnv | Record<string, string | undefined> = process.env,
): PrivilegedSupabaseEnv {
  assertServerOnlyRuntime()

  const target = resolveSupabaseTarget(env)
  if (!target.ok) {
    return { ok: false, message: target.message }
  }

  const serviceRoleKey = target.serviceRoleKey
    ? sanitizeSecretEnvValue(target.serviceRoleKey)
    : ""

  if (!target.url || !serviceRoleKey) {
    return { ok: false, message: PRIVILEGED_ENV_ERROR }
  }

  if (
    serviceRoleKey === sanitizeSecretEnvValue(target.publishableKey) ||
    serviceRoleKey === sanitizeSecretEnvValue(target.anonKey)
  ) {
    return {
      ok: false,
      message:
        "Service-role key must not equal the publishable or anon key.",
    }
  }

  try {
    assertServiceRoleJwtShape(serviceRoleKey)
  } catch (error) {
    return {
      ok: false,
      message:
        error instanceof Error ? error.message : PRIVILEGED_ENV_ERROR,
    }
  }

  return { ok: true, url: target.url, serviceRoleKey }
}

/**
 * Creates a service-role Supabase client that bypasses RLS.
 * Use only from trusted server code after an independent admin authorization check.
 */
export function createPrivilegedClient(
  env: NodeJS.ProcessEnv | Record<string, string | undefined> = process.env,
): SupabaseClient {
  assertServerOnlyRuntime()
  const resolved = readPrivilegedSupabaseEnv(env)
  if (!resolved.ok) {
    throw new Error(resolved.message)
  }

  return createClient(resolved.url, resolved.serviceRoleKey, {
    auth: {
      persistSession: false,
      autoRefreshToken: false,
      detectSessionInUrl: false,
    },
  })
}
