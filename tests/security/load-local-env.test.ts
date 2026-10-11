import { existsSync, mkdirSync, mkdtempSync, writeFileSync, rmSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { afterEach, describe, expect, it } from "vitest"
import {
  applyLocalEnvFromFiles,
  parseEnvFileContents,
  resolvePpcProjectRoot,
  stripEnvQuotes,
} from "./helpers/load-local-env"

describe("load-local-env (no database, no secrets logged)", () => {
  const createdDirs: string[] = []
  const touchedKeys: string[] = []

  afterEach(() => {
    for (const key of touchedKeys.splice(0)) {
      delete process.env[key]
    }
    for (const dir of createdDirs.splice(0)) {
      rmSync(dir, { recursive: true, force: true })
    }
  })

  it("stripEnvQuotes removes one matching quote pair", () => {
    expect(stripEnvQuotes('  "abc"  ')).toBe("abc")
    expect(stripEnvQuotes("  'xyz'  ")).toBe("xyz")
    expect(stripEnvQuotes("plain")).toBe("plain")
  })

  it("parseEnvFileContents ignores comments and supports quoted values", () => {
    const parsed = parseEnvFileContents(`
# comment
SUPABASE_URL=http://127.0.0.1:54321
SUPABASE_ANON_KEY="eyJtest.anon.sig"
export PPC_RLS_FIXTURE_PASSWORD='fixture-pass'
`)
    expect(parsed.SUPABASE_URL).toBe("http://127.0.0.1:54321")
    expect(parsed.SUPABASE_ANON_KEY).toBe("eyJtest.anon.sig")
    expect(parsed.PPC_RLS_FIXTURE_PASSWORD).toBe("fixture-pass")
  })

  it("applyLocalEnvFromFiles prefers .env.local over .env and never overrides shell", () => {
    const dir = mkdtempSync(join(tmpdir(), "ppc-env-"))
    createdDirs.push(dir)

    writeFileSync(
      join(dir, ".env"),
      "SUPABASE_SERVICE_ROLE_KEY=from-dotenv-stale\nSUPABASE_URL=http://127.0.0.1:54321\n",
      "utf8",
    )
    writeFileSync(
      join(dir, ".env.local"),
      'SUPABASE_SERVICE_ROLE_KEY="from-dotenv-local"\nSUPABASE_ANON_KEY=anon-from-local\n',
      "utf8",
    )

    const shellKey = "PPC_TEST_SHELL_KEEP"
    process.env[shellKey] = "shell-wins"
    touchedKeys.push(shellKey, "SUPABASE_SERVICE_ROLE_KEY", "SUPABASE_URL", "SUPABASE_ANON_KEY")

    delete process.env.SUPABASE_SERVICE_ROLE_KEY
    delete process.env.SUPABASE_URL
    delete process.env.SUPABASE_ANON_KEY

    applyLocalEnvFromFiles({ rootDir: dir, once: false })

    expect(process.env.SUPABASE_SERVICE_ROLE_KEY).toBe("from-dotenv-local")
    expect(process.env.SUPABASE_URL).toBe("http://127.0.0.1:54321")
    expect(process.env.SUPABASE_ANON_KEY).toBe("anon-from-local")
    expect(process.env[shellKey]).toBe("shell-wins")

    writeFileSync(join(dir, ".env.local"), `${shellKey}=from-file\n`, "utf8")
    applyLocalEnvFromFiles({ rootDir: dir, once: false })
    expect(process.env[shellKey]).toBe("shell-wins")
  })

  it("applyLocalEnvFromFiles lets .env.local supply keys absent from .env", () => {
    const dir = mkdtempSync(join(tmpdir(), "ppc-env-"))
    createdDirs.push(dir)

    writeFileSync(join(dir, ".env.local"), "SUPABASE_URL=http://127.0.0.1:54321\n", "utf8")
    touchedKeys.push("SUPABASE_URL")
    delete process.env.SUPABASE_URL

    applyLocalEnvFromFiles({ rootDir: dir, once: false })
    expect(process.env.SUPABASE_URL).toBe("http://127.0.0.1:54321")
  })

  it("resolvePpcProjectRoot is independent of process.cwd()", () => {
    const fromModule = resolvePpcProjectRoot()
    expect(existsSync(join(fromModule, "package.json"))).toBe(true)
    expect(existsSync(join(fromModule, "supabase", "config.toml"))).toBe(true)

    const other = mkdtempSync(join(tmpdir(), "ppc-cwd-"))
    createdDirs.push(other)
    const previousCwd = process.cwd()
    try {
      process.chdir(other)
      expect(resolvePpcProjectRoot()).toBe(fromModule)
    } finally {
      process.chdir(previousCwd)
    }
  })

  it("applyLocalEnvFromFiles loads from resolved root when cwd is elsewhere", () => {
    const fakeRoot = mkdtempSync(join(tmpdir(), "ppc-fake-root-"))
    createdDirs.push(fakeRoot)
    mkdirSync(join(fakeRoot, "supabase"), { recursive: true })
    mkdirSync(join(fakeRoot, "nested", "cwd"), { recursive: true })
    writeFileSync(
      join(fakeRoot, "package.json"),
      JSON.stringify({ name: "ppc-elearning", private: true }),
      "utf8",
    )
    writeFileSync(
      join(fakeRoot, "supabase", "config.toml"),
      'project_id = "ppc"\n',
      "utf8",
    )
    writeFileSync(
      join(fakeRoot, ".env.local"),
      "PPC_TEST_ENV_ROOT_MARKER=from-fake-project-root\n",
      "utf8",
    )

    const nestedCwd = join(fakeRoot, "nested", "cwd")
    expect(resolvePpcProjectRoot(nestedCwd)).toBe(fakeRoot)

    const markerKey = "PPC_TEST_ENV_ROOT_MARKER"
    touchedKeys.push(markerKey)
    delete process.env[markerKey]

    const previousCwd = process.cwd()
    try {
      process.chdir(nestedCwd)
      applyLocalEnvFromFiles({
        rootDir: resolvePpcProjectRoot(nestedCwd),
        once: false,
      })
      expect(process.env[markerKey]).toBe("from-fake-project-root")
    } finally {
      process.chdir(previousCwd)
    }
  })
})
