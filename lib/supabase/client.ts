import { createBrowserClient } from "@supabase/ssr"

import { PUBLIC_SUPABASE_ENV_ERROR } from "@/lib/auth/env"

/**
 * Browser Supabase client. Uses the public URL and publishable key only.
 * Reads `process.env.NEXT_PUBLIC_*` directly so Next.js can statically inline them.
 * Those values are injected from PPC_SUPABASE_ENV + LOCAL_ / CLOUD_ vars in next.config.mjs
 * so the browser targets the same project as the server Auth client.
 */
export function createClient() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim() ?? ""
  const publishableKey = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY?.trim() ?? ""
  if (!url || !publishableKey) {
    throw new Error(PUBLIC_SUPABASE_ENV_ERROR)
  }
  return createBrowserClient(url, publishableKey)
}
