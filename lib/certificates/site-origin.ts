import { headers } from "next/headers"

/** Origin of the current request, used to print the public verification link. */
export async function siteOrigin(): Promise<string> {
  const h = await headers()
  const host = h.get("x-forwarded-host") ?? h.get("host") ?? "localhost:3000"
  const local = /^(localhost|127\.0\.0\.1|\[::1\])(:\d+)?$/.test(host)
  const proto = h.get("x-forwarded-proto") ?? (local ? "http" : "https")
  return `${proto}://${host}`
}

export async function verifyUrlFor(code: string): Promise<string> {
  return `${await siteOrigin()}/verify/${encodeURIComponent(code)}`
}
