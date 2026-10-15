import { readPublicSupabaseEnv } from "@/lib/auth/env"
import { createClient } from "@/lib/supabase/server"

/** Email from a verified access token. Does not read editable user metadata. */
export async function getSignedInEmail(): Promise<string | null> {
  if (!readPublicSupabaseEnv().ok) return null
  try {
    const supabase = await createClient()
    const { data, error } = await supabase.auth.getClaims()
    if (error || !data?.claims) return null
    return typeof data.claims.email === "string" ? data.claims.email : null
  } catch {
    return null
  }
}
