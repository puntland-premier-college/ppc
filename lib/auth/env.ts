import {
  resolvePublicSupabaseTarget,
  type SupabaseTargetMode,
} from "@/lib/auth/supabase-target"

export const PUBLIC_SUPABASE_ENV_ERROR =
  "Sign-in is not configured. Add the public Supabase URL and publishable key for the selected PPC_SUPABASE_ENV (local or cloud)."

export type PublicSupabaseEnv =
  | { ok: true; url: string; publishableKey: string; mode: SupabaseTargetMode }
  | { ok: false; message: string }

/**
 * Reads the public Supabase settings for the selected target.
 *
 * Resolution uses PPC_SUPABASE_ENV + LOCAL_* / CLOUD_* (see supabase-target.ts).
 * Browser code must still read `process.env.NEXT_PUBLIC_*` directly; those values
 * are injected from the same resolution in `next.config.mjs` so client and server
 * share one project.
 *
 * Optional `env` is for unit tests only. Never includes secret values in errors.
 */
export function readPublicSupabaseEnv(env?: NodeJS.ProcessEnv): PublicSupabaseEnv {
  const resolved = resolvePublicSupabaseTarget(env ?? process.env)
  if (!resolved.ok) {
    return { ok: false, message: resolved.message || PUBLIC_SUPABASE_ENV_ERROR }
  }
  return {
    ok: true,
    url: resolved.url,
    publishableKey: resolved.publishableKey,
    mode: resolved.mode,
  }
}
