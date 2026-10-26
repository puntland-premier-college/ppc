import { readFileSync } from "node:fs"
import { join } from "node:path"
import { describe, expect, it } from "vitest"

import {
  parseSafeHttpUrl,
  resolveExternalVideoEmbed,
  safeExternalHref,
} from "@/lib/learning/external-video"

const ROOT = join(__dirname, "../..")

describe("resolveExternalVideoEmbed — YouTube", () => {
  it("accepts watch URLs", () => {
    const result = resolveExternalVideoEmbed(
      "https://www.youtube.com/watch?v=YG6bQYI4NB4",
    )
    expect(result).toEqual({
      ok: true,
      provider: "youtube",
      embedUrl: "https://www.youtube-nocookie.com/embed/YG6bQYI4NB4",
      sourceUrl: "https://www.youtube.com/watch?v=YG6bQYI4NB4",
    })
  })

  it("accepts youtu.be short URLs with playlist query", () => {
    const result = resolveExternalVideoEmbed(
      "https://youtu.be/YG6bQYI4NB4?list=PLc6LqxQFwub-6z0ENNdyW4ZHSh9vfoWmY",
    )
    expect(result.ok).toBe(true)
    if (result.ok) {
      expect(result.provider).toBe("youtube")
      expect(result.embedUrl).toBe(
        "https://www.youtube-nocookie.com/embed/YG6bQYI4NB4",
      )
    }
  })

  it("accepts existing embed and nocookie URLs", () => {
    const embed = resolveExternalVideoEmbed(
      "https://www.youtube.com/embed/dQw4w9WgXcQ",
    )
    const nocookie = resolveExternalVideoEmbed(
      "https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ",
    )
    expect(embed).toMatchObject({
      ok: true,
      provider: "youtube",
      embedUrl: "https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ",
    })
    expect(nocookie).toMatchObject({
      ok: true,
      provider: "youtube",
      embedUrl: "https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ",
    })
  })

  it("accepts shorts URLs", () => {
    const result = resolveExternalVideoEmbed(
      "https://www.youtube.com/shorts/abcdefghijk",
    )
    expect(result).toMatchObject({
      ok: true,
      provider: "youtube",
      embedUrl: "https://www.youtube-nocookie.com/embed/abcdefghijk",
    })
  })
})

describe("resolveExternalVideoEmbed — Vimeo", () => {
  it("accepts canonical vimeo.com URLs", () => {
    const result = resolveExternalVideoEmbed("https://vimeo.com/123456789")
    expect(result).toEqual({
      ok: true,
      provider: "vimeo",
      embedUrl: "https://player.vimeo.com/video/123456789",
      sourceUrl: "https://vimeo.com/123456789",
    })
  })

  it("accepts player.vimeo.com embed URLs", () => {
    const result = resolveExternalVideoEmbed(
      "https://player.vimeo.com/video/987654321",
    )
    expect(result).toMatchObject({
      ok: true,
      provider: "vimeo",
      embedUrl: "https://player.vimeo.com/video/987654321",
    })
  })

  it("accepts channel-style Vimeo paths", () => {
    const result = resolveExternalVideoEmbed(
      "https://vimeo.com/channels/staffpicks/76979871",
    )
    expect(result).toMatchObject({
      ok: true,
      provider: "vimeo",
      embedUrl: "https://player.vimeo.com/video/76979871",
    })
  })
})

describe("resolveExternalVideoEmbed — rejection", () => {
  it("rejects empty and whitespace", () => {
    for (const raw of [null, "", "   "] as const) {
      const result = resolveExternalVideoEmbed(raw)
      expect(result.ok).toBe(false)
      if (!result.ok) expect(result.reason).toBe("empty")
    }
  })

  it("rejects malformed and malicious schemes", () => {
    for (const raw of [
      "not a url",
      "javascript:alert(1)",
      "data:text/html,<script>alert(1)</script>",
      "vbscript:msgbox(1)",
      "file:///etc/passwd",
    ]) {
      const result = resolveExternalVideoEmbed(raw)
      expect(result.ok, raw).toBe(false)
      if (!result.ok) {
        expect(result.reason).toBe("invalid")
        expect(result.sourceUrl).toBeNull()
      }
      expect(safeExternalHref(raw)).toBeNull()
      expect(parseSafeHttpUrl(raw)).toBeNull()
    }
  })

  it("rejects URLs with embedded credentials", () => {
    const result = resolveExternalVideoEmbed(
      "https://user:pass@www.youtube.com/watch?v=dQw4w9WgXcQ",
    )
    expect(result.ok).toBe(false)
    expect(safeExternalHref("https://user:pass@example.com/video")).toBeNull()
  })

  it("marks unapproved hosts as unsupported without producing embed URLs", () => {
    const result = resolveExternalVideoEmbed(
      "https://evil.example/watch?v=dQw4w9WgXcQ",
    )
    expect(result).toEqual({
      ok: false,
      reason: "unsupported",
      sourceUrl: "https://evil.example/watch?v=dQw4w9WgXcQ",
    })
    expect(JSON.stringify(result)).not.toMatch(/iframe|embed\//i)
  })

  it("does not treat lookalike hosts as YouTube", () => {
    const result = resolveExternalVideoEmbed(
      "https://www.youtube.com.evil.example/watch?v=dQw4w9WgXcQ",
    )
    expect(result.ok).toBe(false)
    if (!result.ok) expect(result.reason).toBe("unsupported")
  })

  it("rejects YouTube host without a valid video id", () => {
    const result = resolveExternalVideoEmbed("https://www.youtube.com/watch")
    expect(result.ok).toBe(false)
    if (!result.ok) expect(result.reason).toBe("invalid")
  })
})

describe("student lesson player — video and material rendering", () => {
  const playerSrc = readFileSync(
    join(ROOT, "components/student/courses/lesson-player.tsx"),
    "utf8",
  )

  it("embeds only through resolveExternalVideoEmbed and never builds arbitrary iframe hosts", () => {
    expect(playerSrc).toMatch(/resolveExternalVideoEmbed/)
    expect(playerSrc).toMatch(/safeExternalHref/)
    expect(playerSrc).toMatch(/<iframe/)
    expect(playerSrc).toMatch(/youtube-nocookie|resolved\.embedUrl/)
    expect(playerSrc).not.toMatch(/src=\{material\.externalUrl\}/)
    expect(playerSrc).not.toMatch(/src=\{[^}]*externalUrl/)
  })

  it("explains missing content without inventing materials", () => {
    expect(playerSrc).toMatch(/No content added yet/)
    expect(playerSrc).toMatch(/has not attached learning content yet/)
  })

  it("renders each content type and keeps progress actions", () => {
    expect(playerSrc).toMatch(/Open external link/)
    expect(playerSrc).toMatch(/Open PDF|Open document|Open file|Open video file/)
    expect(playerSrc).toMatch(/student-material-reading/)
    expect(playerSrc).toMatch(/recordLessonAccess/)
    expect(playerSrc).toMatch(/markLessonComplete/)
    expect(playerSrc).toMatch(/student-lesson-nav/)
  })

  it("uses a meaningful iframe title and limited allowlist permissions", () => {
    expect(playerSrc).toMatch(/title=\{`\$\{material\.title\} video player`\}/)
    expect(playerSrc).toMatch(/allow="encrypted-media; picture-in-picture; fullscreen"/)
    expect(playerSrc).not.toMatch(/allow="\*"/)
    expect(playerSrc).toMatch(/rel="noopener noreferrer"/)
  })
})
