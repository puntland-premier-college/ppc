/**
 * Local-only env loader for the Auth + RLS harness.
 * Never logs secret values.
 */

import { ensureLocalSecurityEnvLoaded } from "./load-local-env"

const LOCAL_URL_PREFIXES = ["http://127.0.0.1:", "http://localhost:"] as const

export type SecurityTestEnv = {
  supabaseUrl: string
  anonKey: string
}

export function loadSecurityTestEnv(): SecurityTestEnv {
  ensureLocalSecurityEnvLoaded()

  const supabaseUrl = process.env.SUPABASE_URL?.trim()
  const anonKey = process.env.SUPABASE_ANON_KEY?.trim()

  if (!supabaseUrl) {
    throw new Error(
      "SUPABASE_URL is required. Copy .env.example to .env.local (local Docker only) and set values from local `supabase status -o env`.",
    )
  }

  if (!LOCAL_URL_PREFIXES.some((prefix) => supabaseUrl.startsWith(prefix))) {
    throw new Error(
      `SUPABASE_URL must point at local Supabase (127.0.0.1 or localhost). Received a non-local URL host.`,
    )
  }

  if (!anonKey) {
    throw new Error(
      "SUPABASE_ANON_KEY is required for client-role tests. Do not use the service-role key here.",
    )
  }

  return { supabaseUrl, anonKey }
}

/** True when Phase 1 L0 client tests can run. */
export function hasAnonClientEnv(): boolean {
  try {
    loadSecurityTestEnv()
    return true
  } catch {
    return false
  }
}

/**
 * True when authenticated L1 RLS tests can sign in fixture actors.
 * Requires local URL/anon key plus fixture password env (session).
 * Never loads service-role.
 */
export function hasAuthenticatedFixtureEnv(): boolean {
  try {
    loadSecurityTestEnv()
    // Lazy import avoided — callers also use fixture-actors; keep env.ts free of SR.
    const shared = process.env.PPC_RLS_FIXTURE_PASSWORD?.trim()
    const anyActor =
      process.env.TEST_STUDENT_A_PASSWORD?.trim() ||
      process.env.TEST_ADMIN_PASSWORD?.trim()
    const password = shared || anyActor
    return Boolean(password && password.length >= 8)
  } catch {
    return false
  }
}
