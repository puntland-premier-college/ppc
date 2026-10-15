/**
 * Explicit local env file loader for the PPC security harness.
 * Vitest/Vite does not reliably populate process.env from non-VITE_ keys.
 * Never logs secret values. Never overrides already-set process.env keys.
 */

import { existsSync, readFileSync } from "node:fs"
import { dirname, join, parse as parsePath } from "node:path"
import { fileURLToPath } from "node:url"

const LOADED_MARKER = "__PPC_SECURITY_LOCAL_ENV_LOADED__"

/**
 * Files merged in order; later files override earlier ones.
 * PPC local development prefers `.env.local` only; `.env` is optional/legacy.
 * Already-set process.env (shell/CI) still wins when applying.
 */
const ENV_FILES = [".env", ".env.local"] as const

const HELPER_DIR = dirname(fileURLToPath(import.meta.url))

/**
 * Strip one matching pair of surrounding quotes after trim.
 * Matches service-role sanitize behavior for CLI `KEY="…"` lines.
 */
export function stripEnvQuotes(raw: string): string {
  let value = raw.trim()
  if (
    (value.startsWith('"') && value.endsWith('"') && value.length >= 2) ||
    (value.startsWith("'") && value.endsWith("'") && value.length >= 2)
  ) {
    value = value.slice(1, -1).trim()
  }
  return value
}

/**
 * Parse a dotenv-style file into a key/value map.
 * Supports blank lines, # comments, and optional export prefix.
 * Does not expand nested variables. Never logs values.
 */
export function parseEnvFileContents(text: string): Record<string, string> {
  const out: Record<string, string> = {}
  for (const line of text.split(/\r?\n/)) {
    const trimmed = line.trim()
    if (trimmed.length === 0 || trimmed.startsWith("#")) continue

    const withoutExport = trimmed.startsWith("export ")
      ? trimmed.slice("export ".length).trim()
      : trimmed
    const eq = withoutExport.indexOf("=")
    if (eq <= 0) continue

    const key = withoutExport.slice(0, eq).trim()
    if (!/^[A-Za-z_][A-Za-z0-9_]*$/.test(key)) continue

    const value = stripEnvQuotes(withoutExport.slice(eq + 1))
    out[key] = value
  }
  return out
}

function isPpcProjectRoot(dir: string): boolean {
  const packageJsonPath = join(dir, "package.json")
  const configPath = join(dir, "supabase", "config.toml")
  if (!existsSync(packageJsonPath) || !existsSync(configPath)) {
    return false
  }

  try {
    const pkg = JSON.parse(readFileSync(packageJsonPath, "utf8")) as {
      name?: unknown
    }
    return pkg.name === "ppc-elearning"
  } catch {
    return false
  }
}

/**
 * Resolve the PPC repository root independent of `process.cwd()`.
 * Walks upward from `startDir` (default: this helper's directory) until
 * `package.json` (name `ppc-elearning`) and `supabase/config.toml` are found.
 */
export function resolvePpcProjectRoot(startDir: string = HELPER_DIR): string {
  let dir = startDir
  for (;;) {
    if (isPpcProjectRoot(dir)) {
      return dir
    }
    const parent = dirname(dir)
    if (parent === dir || parsePath(dir).root === dir) {
      break
    }
    dir = parent
  }

  throw new Error(
    "Unable to resolve PPC project root (expected package.json name ppc-elearning and supabase/config.toml).",
  )
}

export type ApplyLocalEnvOptions = {
  /**
   * Project root containing .env / .env.local.
   * Defaults to {@link resolvePpcProjectRoot} (not `process.cwd()`).
   */
  rootDir?: string
  /**
   * When true, skip if already applied in this process.
   * Default true — unit tests may pass false with an isolated rootDir.
   */
  once?: boolean
}

/**
 * Merge `.env` then `.env.local` (local wins), then apply only keys not already
 * set on process.env. Shell / CI env always wins. Never prints secret values.
 */
export function applyLocalEnvFromFiles(options: ApplyLocalEnvOptions = {}): void {
  const rootDir = options.rootDir ?? resolvePpcProjectRoot()
  const once = options.once !== false

  if (once && process.env[LOADED_MARKER] === "1") {
    return
  }

  const merged: Record<string, string> = {}
  for (const fileName of ENV_FILES) {
    const filePath = join(rootDir, fileName)
    if (!existsSync(filePath)) continue

    let text: string
    try {
      text = readFileSync(filePath, "utf8")
    } catch {
      continue
    }

    Object.assign(merged, parseEnvFileContents(text))
  }

  for (const [key, value] of Object.entries(merged)) {
    if (process.env[key] === undefined) {
      process.env[key] = value
    }
  }

  if (once) {
    process.env[LOADED_MARKER] = "1"
  }
}

/** Ensure local env files have been considered (idempotent). */
export function ensureLocalSecurityEnvLoaded(): void {
  applyLocalEnvFromFiles({ once: true })
}
