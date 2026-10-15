import { createServerClient } from "@supabase/ssr"
import { cookies } from "next/headers"

import { readPublicSupabaseEnv } from "@/lib/auth/env"

/** Server Supabase client for Server Components, Server Actions, and Route Handlers. */
export async function createClient() {
  const env = readPublicSupabaseEnv()
  if (!env.ok) {
    throw new Error(env.message)
  }

  const cookieStore = await cookies()

  return createServerClient(env.url, env.publishableKey, {
    cookies: {
      getAll() {
        return cookieStore.getAll()
      },
      setAll(cookiesToSet, _headers) {
        try {
          cookiesToSet.forEach(({ name, value, options }) => cookieStore.set(name, value, options))
        } catch {
          // setAll from a Server Component cannot write cookies.
          // The proxy refreshes the session on the next request.
        }
      },
    },
  })
}
