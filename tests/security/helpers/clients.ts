import { createClient, type SupabaseClient } from "@supabase/supabase-js"
import { loadSecurityTestEnv } from "./env"
import {
  loadFixtureActorCredentials,
  type FixtureActor,
} from "./fixture-actors"

/**
 * Client-role helpers only. Service-role keys must never be imported here.
 */

export function createAnonClient(): SupabaseClient {
  const { supabaseUrl, anonKey } = loadSecurityTestEnv()
  return createClient(supabaseUrl, anonKey, {
    auth: {
      persistSession: false,
      autoRefreshToken: false,
      detectSessionInUrl: false,
    },
  })
}

/**
 * Ordinary authenticated session (anon key + user JWT).
 * For RLS allow/deny assertions — never use service-role here.
 */
export async function createAuthenticatedClient(
  actor: FixtureActor,
): Promise<SupabaseClient> {
  const { supabaseUrl, anonKey } = loadSecurityTestEnv()
  const { email, password } = loadFixtureActorCredentials(actor)
  const client = createClient(supabaseUrl, anonKey, {
    auth: {
      persistSession: false,
      autoRefreshToken: false,
      detectSessionInUrl: false,
    },
  })

  const { error } = await client.auth.signInWithPassword({ email, password })
  if (error) {
    throw new Error(`signInWithPassword failed for ${actor}: ${error.message}`)
  }

  return client
}

export function isPrivilegeDeniedError(error: {
  code?: string
  message?: string
  status?: number
} | null): boolean {
  if (!error) return false
  const message = (error.message ?? "").toLowerCase()
  return (
    error.code === "42501" ||
    error.code === "PGRST301" ||
    error.status === 401 ||
    error.status === 403 ||
    message.includes("permission denied") ||
    message.includes("not authorized") ||
    message.includes("jwt")
  )
}

/**
 * RLS SELECT denial often returns zero rows with no PostgREST error
 * (distinct from SQL privilege denial / 42501).
 */
export function isRlsFilteredSelect(
  data: unknown[] | null,
  error: { code?: string; message?: string; status?: number } | null,
): boolean {
  if (isPrivilegeDeniedError(error)) return false
  if (error) return false
  return data === null || data.length === 0
}
