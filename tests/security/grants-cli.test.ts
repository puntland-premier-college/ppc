import { readFileSync } from "node:fs"
import { dirname, join } from "node:path"
import { fileURLToPath } from "node:url"
import { describe, expect, it } from "vitest"
import {
  assertAllowedGrantStatements,
  buildLocalQueryArgs,
  buildLocalStatusArgs,
  parseLocalSupabaseStatusEnv,
  preparePnpmSpawn,
  quoteArgForWindowsCmd,
  splitGrantStatements,
} from "./fixtures/grants-cli.mjs"

const __dirname = dirname(fileURLToPath(import.meta.url))
const grantsSqlPath = join(__dirname, "fixtures", "apply-local-test-grants.sql")

describe("grants CLI argument construction (no database)", () => {
  it("passes the full GRANT as exactly one trailing positional SQL argument", () => {
    const sql = "grant select on table public.profiles to authenticated"
    const args = buildLocalQueryArgs(sql)

    expect(args).toEqual([
      "dlx",
      "supabase@latest",
      "db",
      "query",
      "--local",
      sql,
    ])
    expect(args.filter((a) => typeof a === "string" && a.includes(" "))).toEqual([
      sql,
    ])
    expect(args).not.toContain("--linked")
    expect(args).not.toContain("--project-ref")
    expect(args).not.toContain("--db-url")
    expect(args).not.toContain("-f")
  })

  it("refuses multi-statement SQL in a single invocation", () => {
    expect(() =>
      buildLocalQueryArgs(
        "grant select on table public.profiles to authenticated; grant select on table public.enrollments to authenticated",
      ),
    ).toThrow(/multi-statement/i)
  })

  it("splits the grants file into single GRANT statements only", () => {
    const sqlText = readFileSync(grantsSqlPath, "utf8")
    const statements = splitGrantStatements(sqlText)
    assertAllowedGrantStatements(statements)

    expect(statements.length).toBeGreaterThan(20)
    for (const stmt of statements) {
      expect(stmt.toLowerCase().startsWith("grant ")).toBe(true)
      expect(stmt.includes(";")).toBe(false)
      const args = buildLocalQueryArgs(stmt)
      expect(args[args.length - 1]).toBe(stmt)
      expect(args.slice(0, 5)).toEqual([
        "dlx",
        "supabase@latest",
        "db",
        "query",
        "--local",
      ])
    }
  })

  it("rejects finance, anon, and DELETE statements", () => {
    expect(() =>
      assertAllowedGrantStatements([
        "grant select on table public.invoices to authenticated",
      ]),
    ).toThrow(/finance/i)

    expect(() =>
      assertAllowedGrantStatements([
        "grant select on table public.profiles to anon",
      ]),
    ).toThrow(/anon/i)

    expect(() =>
      assertAllowedGrantStatements([
        "grant delete on table public.profiles to authenticated",
      ]),
    ).toThrow(/DELETE/i)
  })
})

describe("Windows cmd quoting and status parsing (no database)", () => {
  it("quotes GRANT SQL as a single cmd.exe token", () => {
    const sql = "grant select on table public.profiles to authenticated"
    expect(quoteArgForWindowsCmd(sql)).toBe(`"${sql}"`)
    expect(quoteArgForWindowsCmd("--local")).toBe("--local")
  })

  it("preparePnpmSpawn keeps quoted SQL as one shell argument on win32 shape", () => {
    const sql = "grant select on table public.profiles to authenticated"
    const args = buildLocalQueryArgs(sql)
    // Exercise quoting helper used on Windows regardless of host OS.
    const quoted = args.map(quoteArgForWindowsCmd)
    expect(quoted[quoted.length - 1]).toBe(`"${sql}"`)
    expect(quoted.slice(0, 5)).toEqual([
      "dlx",
      "supabase@latest",
      "db",
      "query",
      "--local",
    ])
    expect(preparePnpmSpawn(args).command).toBe("pnpm")
  })

  it("buildLocalStatusArgs never targets linked/remote flags", () => {
    const args = buildLocalStatusArgs()
    expect(args).toEqual(["dlx", "supabase@latest", "status", "-o", "env"])
    expect(args).not.toContain("--linked")
    expect(args).not.toContain("--project-ref")
    expect(args).not.toContain("--db-url")
    expect(args).not.toContain("--local")
  })

  it("parseLocalSupabaseStatusEnv accepts loopback API and DB ports", () => {
    const sample = [
      "API_URL=http://127.0.0.1:54321",
      "DB_URL=postgresql://postgres:postgres@127.0.0.1:54322/postgres",
      "ANON_KEY=redacted",
    ].join("\n")

    const parsed = parseLocalSupabaseStatusEnv(sample)
    expect(parsed.apiUrl).toBe("http://127.0.0.1:54321")
    expect(parsed.dbHost).toBe("127.0.0.1")
    expect(parsed.dbPort).toBe("54322")
  })

  it("parseLocalSupabaseStatusEnv rejects remote DB hosts", () => {
    const sample = [
      "API_URL=http://127.0.0.1:54321",
      "DB_URL=postgresql://postgres:postgres@db.example.supabase.co:5432/postgres",
    ].join("\n")

    expect(() => parseLocalSupabaseStatusEnv(sample)).toThrow(/54322|loopback/i)
  })
})
