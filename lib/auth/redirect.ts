/** Where a successful sign-in goes when no safe `next` path is provided. */
export const DEFAULT_AUTH_REDIRECT = "/student"

/**
 * Returns an in-app path. External, protocol-relative, and encoded bypasses
 * fall back to the default so callback and login links cannot open-redirect.
 */
export function safeNextPath(input: string | null | undefined, fallback = DEFAULT_AUTH_REDIRECT): string {
  if (typeof input !== "string") return fallback
  const trimmed = input.trim()
  if (!trimmed || !isSafeInternalPath(trimmed)) return fallback

  let decoded = trimmed
  try {
    decoded = decodeURIComponent(trimmed)
  } catch {
    return fallback
  }
  if (!isSafeInternalPath(decoded)) return fallback

  try {
    const twice = decodeURIComponent(decoded)
    if (!isSafeInternalPath(twice)) return fallback
    decoded = twice
  } catch {
    return fallback
  }

  try {
    const url = new URL(decoded, "http://ppc.internal")
    if (url.origin !== "http://ppc.internal") return fallback
    if (url.username || url.password) return fallback
    if (!url.pathname.startsWith("/") || url.pathname.startsWith("//")) return fallback
    return `${url.pathname}${url.search}${url.hash}`
  } catch {
    return fallback
  }
}

export function publicOriginFromHeaders(headerStore: Headers): string | null {
  const rawHost = headerStore.get("x-forwarded-host") ?? headerStore.get("host")
  if (!rawHost) return null
  const host = rawHost.split(",")[0]?.trim() ?? ""
  if (!/^[A-Za-z0-9.-]+(?::\d+)?$/.test(host)) return null
  const rawProto = headerStore.get("x-forwarded-proto") ?? "http"
  const proto = rawProto.split(",")[0]?.trim().toLowerCase() ?? ""
  if (proto !== "http" && proto !== "https") return null
  return `${proto}://${host}`
}

function isSafeInternalPath(value: string): boolean {
  if (!value.startsWith("/")) return false
  if (value.startsWith("//") || value.startsWith("/\\")) return false
  if (value.includes("\\") || value.includes("://") || value.includes("@")) return false
  if (/[\u0000-\u001F\u007F]/.test(value)) return false
  return true
}
