/**
 * Safe external video embed helpers for student lesson playback.
 * Client-safe (no server imports). Only YouTube and Vimeo may become iframe src values.
 */

export type ExternalVideoProvider = "youtube" | "vimeo"

export type ExternalVideoEmbedOk = {
  ok: true
  provider: ExternalVideoProvider
  embedUrl: string
  sourceUrl: string
}

export type ExternalVideoEmbedFailure = {
  ok: false
  reason: "invalid" | "unsupported" | "empty"
  /** Original trimmed input when present; never a javascript:/data: URL. */
  sourceUrl: string | null
}

export type ExternalVideoEmbedResult = ExternalVideoEmbedOk | ExternalVideoEmbedFailure

const YOUTUBE_HOSTS = new Set([
  "youtube.com",
  "www.youtube.com",
  "m.youtube.com",
  "music.youtube.com",
  "youtu.be",
  "www.youtu.be",
  "youtube-nocookie.com",
  "www.youtube-nocookie.com",
])

const VIMEO_HOSTS = new Set(["vimeo.com", "www.vimeo.com", "player.vimeo.com"])

/** YouTube video ids are typically 11 URL-safe characters. */
const YOUTUBE_ID_RE = /^[\w-]{11}$/
const VIMEO_ID_RE = /^\d{6,12}$/

function trimInput(raw: string | null | undefined): string | null {
  if (raw == null) return null
  const t = raw.trim()
  return t.length > 0 ? t : null
}

/**
 * Parses http(s) URLs only. Rejects javascript:, data:, and other schemes.
 * Returns null when the value must never be used as a link or iframe src.
 */
export function parseSafeHttpUrl(raw: string | null | undefined): URL | null {
  const input = trimInput(raw)
  if (!input) return null

  let parsed: URL
  try {
    parsed = new URL(input)
  } catch {
    return null
  }

  if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
    return null
  }

  // Block credentials in the authority (user:pass@host).
  if (parsed.username || parsed.password) {
    return null
  }

  return parsed
}

/** Safe href for "open externally" — https preferred; http allowed only for valid hosts. */
export function safeExternalHref(raw: string | null | undefined): string | null {
  const parsed = parseSafeHttpUrl(raw)
  return parsed ? parsed.toString() : null
}

function youtubeIdFromPath(pathname: string): string | null {
  const parts = pathname.split("/").filter(Boolean)
  if (parts.length === 0) return null

  // /embed/ID, /shorts/ID, /live/ID, /v/ID
  const markers = new Set(["embed", "shorts", "live", "v", "e"])
  if (parts.length >= 2 && markers.has(parts[0]!)) {
    const id = parts[1]!
    return YOUTUBE_ID_RE.test(id) ? id : null
  }

  // youtu.be/ID
  if (parts.length >= 1 && YOUTUBE_ID_RE.test(parts[0]!)) {
    return parts[0]!
  }

  return null
}

function extractYoutubeId(url: URL): string | null {
  const host = url.hostname.toLowerCase()
  if (!YOUTUBE_HOSTS.has(host)) return null

  if (host === "youtu.be" || host === "www.youtu.be") {
    return youtubeIdFromPath(url.pathname)
  }

  const fromQuery = url.searchParams.get("v")
  if (fromQuery && YOUTUBE_ID_RE.test(fromQuery)) {
    return fromQuery
  }

  return youtubeIdFromPath(url.pathname)
}

function extractVimeoId(url: URL): string | null {
  const host = url.hostname.toLowerCase()
  if (!VIMEO_HOSTS.has(host)) return null

  const parts = url.pathname.split("/").filter(Boolean)
  if (parts.length === 0) return null

  // player.vimeo.com/video/123456789
  if (host === "player.vimeo.com") {
    if (parts[0] === "video" && parts[1] && VIMEO_ID_RE.test(parts[1])) {
      return parts[1]
    }
    return null
  }

  // vimeo.com/123456789
  // vimeo.com/channels/staffpicks/123456789
  // vimeo.com/groups/.../videos/123456789
  for (let i = parts.length - 1; i >= 0; i -= 1) {
    const part = parts[i]!
    if (VIMEO_ID_RE.test(part)) return part
  }

  return null
}

/**
 * Resolves an external video URL to a same-origin-safe embed URL for approved hosts.
 * Unapproved hosts never produce an embedUrl (use safeExternalHref for a fallback link).
 */
export function resolveExternalVideoEmbed(
  raw: string | null | undefined,
): ExternalVideoEmbedResult {
  const input = trimInput(raw)
  if (!input) {
    return { ok: false, reason: "empty", sourceUrl: null }
  }

  const parsed = parseSafeHttpUrl(input)
  if (!parsed) {
    return { ok: false, reason: "invalid", sourceUrl: null }
  }

  const sourceUrl = parsed.toString()
  const host = parsed.hostname.toLowerCase()

  const youtubeId = extractYoutubeId(parsed)
  if (youtubeId) {
    return {
      ok: true,
      provider: "youtube",
      embedUrl: `https://www.youtube-nocookie.com/embed/${youtubeId}`,
      sourceUrl,
    }
  }

  const vimeoId = extractVimeoId(parsed)
  if (vimeoId) {
    return {
      ok: true,
      provider: "vimeo",
      embedUrl: `https://player.vimeo.com/video/${vimeoId}`,
      sourceUrl,
    }
  }

  if (YOUTUBE_HOSTS.has(host) || VIMEO_HOSTS.has(host)) {
    // Known host but could not extract a video id.
    return { ok: false, reason: "invalid", sourceUrl }
  }

  return { ok: false, reason: "unsupported", sourceUrl }
}
