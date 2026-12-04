/**
 * The public college website (separate project). The portal no longer has public pages:
 * "Back to website" links go here. Set it in Admin → Settings → College details (Website),
 * or with NEXT_PUBLIC_WEBSITE_URL as a fallback. Null when neither is set.
 */

import { getCollegeSettings } from "@/lib/settings/settings"

function clean(url: string | undefined | null): string | null {
  const t = (url ?? "").trim()
  if (!t) return null
  try {
    const u = new URL(t)
    return u.protocol === "https:" || u.protocol === "http:" ? u.toString().replace(/\/$/, "") : null
  } catch {
    return null
  }
}

export async function getWebsiteUrl(): Promise<string | null> {
  const college = await getCollegeSettings()
  return clean(college.website) ?? clean(process.env.NEXT_PUBLIC_WEBSITE_URL)
}
