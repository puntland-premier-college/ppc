/**
 * Inject NEXT_PUBLIC_* from PPC_SUPABASE_ENV + LOCAL_ / CLOUD_ vars so the
 * browser client and server Auth clients target the same Supabase project.
 * Keep this resolution aligned with lib/auth/supabase-target.ts.
 */

function trim(value) {
  return typeof value === "string" ? value.trim() : ""
}

function resolveSupabaseMode(env) {
  const raw = trim(env.PPC_SUPABASE_ENV).toLowerCase()
  if (raw === "cloud") return "cloud"
  if (raw === "local") return "local"
  if (raw === "") {
    return trim(env.VERCEL_ENV) === "production" ? "cloud" : "local"
  }
  throw new Error('PPC_SUPABASE_ENV must be "local" or "cloud".')
}

function resolvePublicSupabase(env) {
  const mode = resolveSupabaseMode(env)
  let url = ""
  let publishableKey = ""

  if (mode === "local") {
    url = trim(env.LOCAL_SUPABASE_URL) || trim(env.SUPABASE_URL)
    publishableKey =
      trim(env.LOCAL_SUPABASE_PUBLISHABLE_KEY) ||
      trim(env.LOCAL_SUPABASE_ANON_KEY) ||
      trim(env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY) ||
      trim(env.SUPABASE_ANON_KEY)
  } else {
    url = trim(env.CLOUD_SUPABASE_URL) || trim(env.NEXT_PUBLIC_SUPABASE_URL)
    publishableKey =
      trim(env.CLOUD_SUPABASE_PUBLISHABLE_KEY) ||
      trim(env.CLOUD_SUPABASE_ANON_KEY) ||
      trim(env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY)
  }

  return { mode, url, publishableKey }
}

const resolved = resolvePublicSupabase(process.env)

if (!resolved.url || !resolved.publishableKey) {
  console.warn(
    `[ppc] Supabase public config incomplete for mode="${resolved.mode}". Set LOCAL_* or CLOUD_* in .env.local (or NEXT_PUBLIC_* on Vercel).`,
  )
}

/** @type {import('next').NextConfig} */
const nextConfig = {
  experimental: {
    serverActions: {
      // Default is 1mb, which rejected admission document uploads over 1 MB.
      // Uploads are capped at 4 MB in lib/admin/student-registration/storage.ts;
      // the extra room covers multipart overhead.
      bodySizeLimit: "5mb",
    },
  },
  env: {
    // Inlined into client + server so browser and Auth share the selected project.
    NEXT_PUBLIC_SUPABASE_URL: resolved.url,
    NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: resolved.publishableKey,
  },
}

export default nextConfig
