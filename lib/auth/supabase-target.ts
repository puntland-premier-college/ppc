/**
 * Resolves which Supabase project (local Docker vs hosted cloud) the app uses.
 *
 * Selector: PPC_SUPABASE_ENV=local|cloud (default: local).
 * Vercel production exception when the selector is absent: use cloud / existing
 * NEXT_PUBLIC_* so hosted deploys keep working without `.env.local`.
 *
 * Explicit `PPC_SUPABASE_ENV=local` or `cloud` never silently falls back to the
 * other target's credentials.
 */

export type SupabaseTargetMode = "local" | "cloud"

export type ResolvedSupabaseTarget =
  | {
      ok: true
      mode: SupabaseTargetMode
      url: string
      publishableKey: string
      anonKey: string
      /** Present only when a service-role value exists for the selected mode. */
      serviceRoleKey: string | null
    }
  | { ok: false; mode: SupabaseTargetMode; message: string; missing: string[] }

const LOCAL_URLS = new Set([
  "http://127.0.0.1:54321",
  "http://localhost:54321",
])

function trim(value: string | undefined): string {
  return value?.trim() ?? ""
}

function isHostedSupabaseUrl(url: string): boolean {
  try {
    return /\.supabase\.co$/i.test(new URL(url).hostname)
  } catch {
    return false
  }
}

/**
 * Parse PPC_SUPABASE_ENV.
 * - unset / empty → local (dev default), except Vercel production → cloud
 * - invalid → error mode via null
 */
export function readSupabaseTargetMode(
  env: NodeJS.ProcessEnv | Record<string, string | undefined> = process.env,
): { ok: true; mode: SupabaseTargetMode } | { ok: false; message: string } {
  const raw = trim(env.PPC_SUPABASE_ENV).toLowerCase()
  if (raw === "local") return { ok: true, mode: "local" }
  if (raw === "cloud") return { ok: true, mode: "cloud" }
  if (raw === "") {
    if (trim(env.VERCEL_ENV) === "production") {
      return { ok: true, mode: "cloud" }
    }
    return { ok: true, mode: "local" }
  }
  return {
    ok: false,
    message: 'PPC_SUPABASE_ENV must be "local" or "cloud".',
  }
}

function missingNames(
  mode: SupabaseTargetMode,
  url: string,
  publishableKey: string,
): string[] {
  const missing: string[] = []
  if (mode === "local") {
    if (!url) missing.push("LOCAL_SUPABASE_URL")
    if (!publishableKey) {
      missing.push("LOCAL_SUPABASE_PUBLISHABLE_KEY")
      missing.push("LOCAL_SUPABASE_ANON_KEY")
    }
  } else {
    if (!url) missing.push("CLOUD_SUPABASE_URL")
    if (!publishableKey) {
      missing.push("CLOUD_SUPABASE_PUBLISHABLE_KEY")
      missing.push("CLOUD_SUPABASE_ANON_KEY")
    }
  }
  return missing
}

/**
 * Resolve URL + public keys (+ optional service role) for the active target.
 * Never logs secret values.
 */
export function resolveSupabaseTarget(
  env: NodeJS.ProcessEnv | Record<string, string | undefined> = process.env,
): ResolvedSupabaseTarget {
  const modeResult = readSupabaseTargetMode(env)
  if (!modeResult.ok) {
    return {
      ok: false,
      mode: "local",
      message: modeResult.message,
      missing: ["PPC_SUPABASE_ENV"],
    }
  }

  const { mode } = modeResult
  const selectorExplicit = trim(env.PPC_SUPABASE_ENV) !== ""

  let url = ""
  let publishableKey = ""
  let anonKey = ""
  let serviceRoleKey: string | null = null

  if (mode === "local") {
    url = trim(env.LOCAL_SUPABASE_URL)
    anonKey = trim(env.LOCAL_SUPABASE_ANON_KEY)
    publishableKey =
      trim(env.LOCAL_SUPABASE_PUBLISHABLE_KEY) || anonKey
    const sr = trim(env.LOCAL_SUPABASE_SERVICE_ROLE_KEY)
    serviceRoleKey = sr || null

    // Legacy aliases only when selector is not forcing the other target and
    // local-prefixed vars are empty (older .env.local / tests).
    if (!url) url = trim(env.SUPABASE_URL)
    if (!anonKey) anonKey = trim(env.SUPABASE_ANON_KEY)
    if (!publishableKey) {
      publishableKey =
        trim(env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY) || anonKey
    }
    if (!serviceRoleKey) {
      const legacy = trim(env.SUPABASE_SERVICE_ROLE_KEY)
      serviceRoleKey = legacy || null
    }
  } else {
    url = trim(env.CLOUD_SUPABASE_URL)
    anonKey = trim(env.CLOUD_SUPABASE_ANON_KEY)
    publishableKey =
      trim(env.CLOUD_SUPABASE_PUBLISHABLE_KEY) || anonKey
    const sr = trim(env.CLOUD_SUPABASE_SERVICE_ROLE_KEY)
    serviceRoleKey = sr || null

    // Vercel / hosted: allow existing NEXT_PUBLIC_* as cloud public source when
    // CLOUD_* public vars are unset (production source of truth).
    if (!url) url = trim(env.NEXT_PUBLIC_SUPABASE_URL)
    if (!publishableKey) {
      publishableKey = trim(env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY)
    }
    if (!anonKey) anonKey = publishableKey
  }

  if (!url || !publishableKey) {
    const missing = missingNames(mode, url, publishableKey)
    return {
      ok: false,
      mode,
      message: `Supabase ${mode} environment is not configured. Missing: ${missing.join(", ")}.`,
      missing,
    }
  }

  if (mode === "local" && !LOCAL_URLS.has(url)) {
    return {
      ok: false,
      mode,
      message:
        "LOCAL_SUPABASE_URL must be http://127.0.0.1:54321 or http://localhost:54321.",
      missing: ["LOCAL_SUPABASE_URL"],
    }
  }

  if (mode === "cloud" && selectorExplicit && LOCAL_URLS.has(url)) {
    return {
      ok: false,
      mode,
      message:
        "CLOUD_SUPABASE_URL must not point at local Docker when PPC_SUPABASE_ENV=cloud.",
      missing: ["CLOUD_SUPABASE_URL"],
    }
  }

  if (mode === "local" && isHostedSupabaseUrl(url)) {
    return {
      ok: false,
      mode,
      message:
        "LOCAL_SUPABASE_URL must not be a hosted Supabase URL when PPC_SUPABASE_ENV=local.",
      missing: ["LOCAL_SUPABASE_URL"],
    }
  }

  return {
    ok: true,
    mode,
    url,
    publishableKey,
    anonKey: anonKey || publishableKey,
    serviceRoleKey,
  }
}

/** Public URL + publishable key for Auth clients (no service-role). */
export function resolvePublicSupabaseTarget(
  env: NodeJS.ProcessEnv | Record<string, string | undefined> = process.env,
):
  | { ok: true; mode: SupabaseTargetMode; url: string; publishableKey: string }
  | { ok: false; message: string } {
  const resolved = resolveSupabaseTarget(env)
  if (!resolved.ok) {
    return { ok: false, message: resolved.message }
  }
  return {
    ok: true,
    mode: resolved.mode,
    url: resolved.url,
    publishableKey: resolved.publishableKey,
  }
}
