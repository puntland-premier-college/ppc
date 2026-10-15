import { describe, expect, it } from "vitest"

import { readPublicSupabaseEnv } from "@/lib/auth/env"
import {
  readSupabaseTargetMode,
  resolveSupabaseTarget,
} from "@/lib/auth/supabase-target"

describe("supabase target selector", () => {
  it("defaults to local when PPC_SUPABASE_ENV is absent", () => {
    const mode = readSupabaseTargetMode({})
    expect(mode).toEqual({ ok: true, mode: "local" })
  })

  it("uses cloud on Vercel production when selector is absent", () => {
    const mode = readSupabaseTargetMode({ VERCEL_ENV: "production" })
    expect(mode).toEqual({ ok: true, mode: "cloud" })
  })

  it("honors explicit local and cloud selectors", () => {
    expect(readSupabaseTargetMode({ PPC_SUPABASE_ENV: "local" })).toEqual({
      ok: true,
      mode: "local",
    })
    expect(readSupabaseTargetMode({ PPC_SUPABASE_ENV: "cloud" })).toEqual({
      ok: true,
      mode: "cloud",
    })
    expect(readSupabaseTargetMode({ PPC_SUPABASE_ENV: "staging" }).ok).toBe(
      false,
    )
  })

  it("resolves local public config from LOCAL_* only (no silent cloud fallback)", () => {
    const result = resolveSupabaseTarget({
      PPC_SUPABASE_ENV: "local",
      LOCAL_SUPABASE_URL: "http://127.0.0.1:54321",
      LOCAL_SUPABASE_PUBLISHABLE_KEY: "local-pub",
      LOCAL_SUPABASE_ANON_KEY: "local-anon",
      CLOUD_SUPABASE_URL: "https://example.supabase.co",
      CLOUD_SUPABASE_PUBLISHABLE_KEY: "cloud-pub",
    })
    expect(result.ok).toBe(true)
    if (result.ok) {
      expect(result.mode).toBe("local")
      expect(result.url).toBe("http://127.0.0.1:54321")
      expect(result.publishableKey).toBe("local-pub")
    }
  })

  it("resolves cloud public config from CLOUD_*", () => {
    const result = resolveSupabaseTarget({
      PPC_SUPABASE_ENV: "cloud",
      CLOUD_SUPABASE_URL: "https://example.supabase.co",
      CLOUD_SUPABASE_PUBLISHABLE_KEY: "cloud-pub",
      LOCAL_SUPABASE_URL: "http://127.0.0.1:54321",
      LOCAL_SUPABASE_PUBLISHABLE_KEY: "local-pub",
    })
    expect(result.ok).toBe(true)
    if (result.ok) {
      expect(result.mode).toBe("cloud")
      expect(result.url).toBe("https://example.supabase.co")
      expect(result.publishableKey).toBe("cloud-pub")
    }
  })

  it("rejects hosted URL when mode is local", () => {
    const result = resolveSupabaseTarget({
      PPC_SUPABASE_ENV: "local",
      LOCAL_SUPABASE_URL: "https://abcdefghijabcdefghij.supabase.co",
      LOCAL_SUPABASE_PUBLISHABLE_KEY: "x",
    })
    expect(result.ok).toBe(false)
  })

  it("fails clearly when selected cloud credentials are missing", () => {
    const result = readPublicSupabaseEnv({
      PPC_SUPABASE_ENV: "cloud",
      LOCAL_SUPABASE_URL: "http://127.0.0.1:54321",
      LOCAL_SUPABASE_PUBLISHABLE_KEY: "local-only",
    } as unknown as NodeJS.ProcessEnv)
    expect(result.ok).toBe(false)
    if (!result.ok) {
      expect(result.message).toMatch(/CLOUD_SUPABASE_/)
      expect(result.message).not.toContain("local-only")
    }
  })

  it("keeps browser and server public resolution aligned for local", () => {
    const env = {
      PPC_SUPABASE_ENV: "local",
      LOCAL_SUPABASE_URL: "http://127.0.0.1:54321",
      LOCAL_SUPABASE_PUBLISHABLE_KEY: "local-pub",
    } as unknown as NodeJS.ProcessEnv
    const pub = readPublicSupabaseEnv(env)
    const target = resolveSupabaseTarget(env)
    expect(pub.ok && target.ok).toBe(true)
    if (pub.ok && target.ok) {
      expect(pub.url).toBe(target.url)
      expect(pub.publishableKey).toBe(target.publishableKey)
      expect(pub.mode).toBe("local")
    }
  })
})
