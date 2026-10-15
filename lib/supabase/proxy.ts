import { createServerClient } from "@supabase/ssr"
import { NextResponse, type NextRequest } from "next/server"

import { readPublicSupabaseEnv } from "@/lib/auth/env"
import { REQUEST_PATH_HEADER } from "@/lib/auth/roles"

/**
 * Refreshes the Auth session cookie and records the pathname for login return URLs.
 * Portal authorization stays in the server layouts.
 */
export async function updateSession(request: NextRequest) {
  request.headers.set(REQUEST_PATH_HEADER, request.nextUrl.pathname)
  let supabaseResponse = NextResponse.next({ request })
  const env = readPublicSupabaseEnv()
  if (!env.ok) return supabaseResponse

  const supabase = createServerClient(env.url, env.publishableKey, {
    cookies: {
      getAll() {
        return request.cookies.getAll()
      },
      setAll(cookiesToSet, headers) {
        cookiesToSet.forEach(({ name, value }) => request.cookies.set(name, value))
        supabaseResponse = NextResponse.next({ request })
        cookiesToSet.forEach(({ name, value, options }) => supabaseResponse.cookies.set(name, value, options))
        Object.entries(headers).forEach(([key, value]) => {
          supabaseResponse.headers.set(key, value)
        })
      },
    },
  })

  try {
    await supabase.auth.getClaims()
  } catch {
    return supabaseResponse
  }

  return supabaseResponse
}
