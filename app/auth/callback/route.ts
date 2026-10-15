import { NextResponse } from "next/server"

import { callbackErrorCode, isAllowedOtpType } from "@/lib/auth/callback"
import { readPublicSupabaseEnv } from "@/lib/auth/env"
import { safeNextPath } from "@/lib/auth/redirect"
import { createClient } from "@/lib/supabase/server"

export async function GET(request: Request) {
  const url = new URL(request.url)
  const failure = callbackErrorCode({
    error: url.searchParams.get("error"),
    errorCode: url.searchParams.get("error_code"),
  })
  if (failure) {
    return NextResponse.redirect(new URL(`/login?error=${failure}`, url.origin))
  }
  if (!readPublicSupabaseEnv().ok) {
    return NextResponse.redirect(new URL("/login?error=config", url.origin))
  }

  const next = safeNextPath(url.searchParams.get("next"))
  const code = url.searchParams.get("code")
  const tokenHash = url.searchParams.get("token_hash")
  const type = url.searchParams.get("type")
  const supabase = await createClient()

  if (code) {
    const { error } = await supabase.auth.exchangeCodeForSession(code)
    if (!error) return NextResponse.redirect(new URL(next, url.origin))
    return NextResponse.redirect(new URL("/login?error=expired", url.origin))
  }

  if (tokenHash && isAllowedOtpType(type)) {
    const { error } = await supabase.auth.verifyOtp({ type, token_hash: tokenHash })
    if (!error) return NextResponse.redirect(new URL(next, url.origin))
    return NextResponse.redirect(new URL("/login?error=expired", url.origin))
  }

  return NextResponse.redirect(new URL("/login?error=link", url.origin))
}
