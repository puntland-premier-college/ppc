/**
 * Service-role client for Auth fixture setup/teardown ONLY.
 * Never import this module from helpers/clients.ts or client-role tests.
 * Never log the service-role key or passwords.
 */

import { createClient, type SupabaseClient } from "@supabase/supabase-js"
import { readFileSync } from "node:fs"
import { join } from "node:path"
import { ensureLocalSecurityEnvLoaded } from "../helpers/load-local-env"

const LOCAL_URLS = new Set([
  "http://127.0.0.1:54321",
  "http://localhost:54321",
])

export const PGRST301_HINT =
  "PostgREST rejected the service-role JWT (PGRST301). Refresh SUPABASE_SERVICE_ROLE_KEY from local `supabase status -o env` (map CLI SERVICE_ROLE_KEY, strip surrounding quotes). Do not use a stale .env key, sb_secret_*, or a key from another stack."

export type ServiceRoleEnv = {
  supabaseUrl: string
  serviceRoleKey: string
}

export function assertLocalSupabaseUrl(url: string): void {
  const trimmed = url.trim()
  if (!LOCAL_URLS.has(trimmed)) {
    throw new Error(
      `Refusing non-local SUPABASE_URL for Auth fixtures. Expected http://127.0.0.1:54321 or http://localhost:54321.`,
    )
  }
}

export function assertPpcProjectId(projectRoot = process.cwd()): void {
  const configPath = join(projectRoot, "supabase", "config.toml")
  const text = readFileSync(configPath, "utf8")
  if (!/^\s*project_id\s*=\s*"ppc"\s*$/m.test(text)) {
    throw new Error(
      `supabase/config.toml must have project_id = "ppc" before applying Auth fixtures.`,
    )
  }
}

/** Fail-closed opt-in for mutating Auth fixture scripts. */
export function assertAuthFixturesOptIn(): void {
  const flag = process.env.PPC_ALLOW_AUTH_FIXTURES?.trim()
  if (flag !== "local-only") {
    throw new Error(
      "Refusing Auth fixture mutation. Set PPC_ALLOW_AUTH_FIXTURES=local-only (local Supabase only).",
    )
  }
}

/**
 * Trim whitespace and remove one matching pair of surrounding quotes.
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
      'SUPABASE_SERVICE_ROLE_KEY must be a 3-segment JWT with role "service_role". Map CLI SERVICE_ROLE_KEY (unquoted); do not use sb_secret_*.',
    )
  }

  const payloadSegment = parts[1]
  const padded = payloadSegment + "=".repeat((4 - (payloadSegment.length % 4)) % 4)
  const json = Buffer.from(padded.replace(/-/g, "+").replace(/_/g, "/"), "base64").toString(
    "utf8",
  )

  try {
    return JSON.parse(json) as unknown
  } catch {
    throw new Error(
      'SUPABASE_SERVICE_ROLE_KEY JWT payload is not valid JSON. Refresh from local `supabase status -o env` (unquoted SERVICE_ROLE_KEY).',
    )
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
      'SUPABASE_SERVICE_ROLE_KEY JWT must include role "service_role". Do not use ANON_KEY, sb_secret_*, or a key from another project.',
    )
  }
}

/**
 * Map PostgREST auth failures to a secret-free operator message.
 */
export function mapPostgrestServiceRoleError(
  context: string,
  error: { code?: string; message?: string } | null,
): Error {
  const code = error?.code ?? ""
  const message = error?.message ?? ""
  if (
    code === "PGRST301" ||
    /no suitable key or wrong key type/i.test(message)
  ) {
    return new Error(`${context}: ${PGRST301_HINT}`)
  }
  return new Error(`${context}: ${message || "unknown PostgREST error"}`)
}

/**
 * Loads service-role env only after mutation opt-in + local URL checks.
 * Never logs the key.
 */
export function loadServiceRoleEnv(): ServiceRoleEnv {
  ensureLocalSecurityEnvLoaded()
  assertAuthFixturesOptIn()

  const selected = process.env.PPC_SUPABASE_ENV?.trim().toLowerCase() ?? ""
  if (selected === "cloud") {
    throw new Error(
      "Refusing Auth fixtures while PPC_SUPABASE_ENV=cloud. Use local Docker only.",
    )
  }

  const supabaseUrl = (
    process.env.LOCAL_SUPABASE_URL?.trim() ||
    process.env.SUPABASE_URL?.trim() ||
    ""
  )
  const rawKey =
    process.env.LOCAL_SUPABASE_SERVICE_ROLE_KEY ||
    process.env.SUPABASE_SERVICE_ROLE_KEY
  const serviceRoleKey = rawKey ? sanitizeSecretEnvValue(rawKey) : ""

  if (!supabaseUrl) {
    throw new Error(
      "LOCAL_SUPABASE_URL (or SUPABASE_URL) is required for Auth fixture setup.",
    )
  }
  assertLocalSupabaseUrl(supabaseUrl)

  if (!serviceRoleKey) {
    throw new Error(
      "LOCAL_SUPABASE_SERVICE_ROLE_KEY is required for fixture setup/teardown. Map CLI SERVICE_ROLE_KEY from `supabase status -o env` (unquoted). Do not put it in client helpers.",
    )
  }

  const anonRaw =
    process.env.LOCAL_SUPABASE_ANON_KEY || process.env.SUPABASE_ANON_KEY
  const anonKey = anonRaw ? sanitizeSecretEnvValue(anonRaw) : ""
  if (anonKey && serviceRoleKey === anonKey) {
    throw new Error(
      "LOCAL_SUPABASE_SERVICE_ROLE_KEY must not equal LOCAL_SUPABASE_ANON_KEY.",
    )
  }

  assertServiceRoleJwtShape(serviceRoleKey)

  return { supabaseUrl, serviceRoleKey }
}

/**
 * Service-role Supabase client. Bypasses RLS — use only to seed/cleanup
 * fixture rows and Auth Admin API users.
 *
 * Fail-closed: requires PPC_ALLOW_AUTH_FIXTURES=local-only, exact local URL,
 * and project_id = "ppc".
 */
export function createServiceRoleClient(): SupabaseClient {
  assertAuthFixturesOptIn()
  assertPpcProjectId()
  const { supabaseUrl, serviceRoleKey } = loadServiceRoleEnv()
  return createClient(supabaseUrl, serviceRoleKey, {
    auth: {
      persistSession: false,
      autoRefreshToken: false,
      detectSessionInUrl: false,
    },
  })
}
