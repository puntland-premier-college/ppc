#!/usr/bin/env node
/**
 * Fail-closed runner: applies apply-local-test-grants.sql to LOCAL Supabase only.
 * Does not print secrets. Does not use --linked, --project-ref, or --db-url.
 *
 * Windows note:
 *   Node cannot launch pnpm.cmd with shell:false reliably (ENOENT / failed spawn).
 *   Status and query use preparePnpmSpawn(): shell:true on Windows with quoted
 *   args so GRANT strings with spaces stay ONE argv token.
 *
 * Required:
 *   PPC_ALLOW_TEST_GRANTS=local-only
 *   SUPABASE_URL=http://127.0.0.1:54321  (or http://localhost:54321)
 *
 * Usage (do not run until explicitly approved):
 *   PPC_ALLOW_TEST_GRANTS=local-only SUPABASE_URL=http://127.0.0.1:54321 pnpm test:security:grants:local
 */

import { spawnSync } from "node:child_process"
import { existsSync, readFileSync } from "node:fs"
import { dirname, join, resolve } from "node:path"
import { fileURLToPath } from "node:url"
import {
  assertAllowedGrantStatements,
  buildLocalQueryArgs,
  buildLocalStatusArgs,
  parseLocalSupabaseStatusEnv,
  preparePnpmSpawn,
  splitGrantStatements,
} from "./grants-cli.mjs"

const __dirname = dirname(fileURLToPath(import.meta.url))
const repoRoot = resolve(__dirname, "../../..")
const sqlPath = join(__dirname, "apply-local-test-grants.sql")
const configPath = join(repoRoot, "supabase", "config.toml")

const ALLOWED_URLS = new Set([
  "http://127.0.0.1:54321",
  "http://localhost:54321",
])

const OPT_IN = "local-only"

function fail(message) {
  console.error(`[ppc-test-grants] REFUSED: ${message}`)
  process.exit(1)
}

function sanitizeCliOutput(text) {
  return text
    .replace(/postgresql:\/\/[^\s]+/gi, "postgresql://<redacted>")
    .replace(/eyJ[A-Za-z0-9_\-]+\.[A-Za-z0-9_\-]+\.[A-Za-z0-9_\-]+/g, "<jwt>")
}

function spawnPnpm(args) {
  const prepared = preparePnpmSpawn(args)
  return spawnSync(prepared.command, prepared.args, {
    cwd: repoRoot,
    encoding: "utf8",
    shell: prepared.shell,
    env: process.env,
    stdio: ["ignore", "pipe", "pipe"],
    windowsHide: true,
  })
}

function assertNoForbiddenArgs(argv) {
  const joined = argv.join(" ").toLowerCase()
  if (joined.includes("--linked")) {
    fail("Refusing --linked (remote project).")
  }
  if (joined.includes("--project-ref")) {
    fail("Refusing --project-ref (remote project).")
  }
  if (joined.includes("--db-url")) {
    fail("Refusing --db-url; this runner only uses supabase db query --local.")
  }
}

function assertOptIn() {
  const flag = process.env.PPC_ALLOW_TEST_GRANTS?.trim()
  if (flag !== OPT_IN) {
    fail(
      `Set PPC_ALLOW_TEST_GRANTS=${OPT_IN} to apply local test grants. Current value is unset or invalid.`,
    )
  }
}

function assertLocalApiUrl() {
  const url = process.env.SUPABASE_URL?.trim()
  if (!url) {
    fail("SUPABASE_URL is required and must be exactly http://127.0.0.1:54321 or http://localhost:54321.")
  }
  if (!ALLOWED_URLS.has(url)) {
    fail(
      "SUPABASE_URL must be exactly http://127.0.0.1:54321 or http://localhost:54321 (no remote hosts).",
    )
  }
}

function assertLocalConfig() {
  if (!existsSync(configPath)) {
    fail("supabase/config.toml not found; refusing to run outside the PPC repo.")
  }
  const config = readFileSync(configPath, "utf8")
  if (!/^\s*project_id\s*=\s*"ppc"\s*$/m.test(config)) {
    fail('supabase/config.toml project_id must be "ppc".')
  }
  if (!existsSync(sqlPath)) {
    fail(`Missing SQL file: ${sqlPath}`)
  }
}

function assertLocalStackStatus() {
  const result = spawnPnpm(buildLocalStatusArgs())

  if (result.error) {
    fail(
      `Failed to spawn local supabase status (${result.error.message}). Ensure pnpm is on PATH.`,
    )
  }

  const combined = `${result.stdout ?? ""}\n${result.stderr ?? ""}`

  // Prefer parsing env output. Non-zero exit can occur when optional services are
  // stopped; still accept if API/DB endpoints prove the local stack is up.
  try {
    parseLocalSupabaseStatusEnv(combined)
  } catch (err) {
    const detail = err instanceof Error ? err.message : String(err)
    if (result.status !== 0) {
      fail(
        `Local Supabase status failed (exit ${result.status}). ${detail} Start the local stack first (\`pnpm dlx supabase@latest start\`).`,
      )
    }
    fail(detail)
  }
}

function runLocalQuery(sql) {
  const args = buildLocalQueryArgs(sql)

  if (args[args.length - 1] !== sql) {
    fail("Internal error: SQL was not preserved as a single CLI argument.")
  }
  if (args.filter((a) => a === "--local").length !== 1) {
    fail("Internal error: expected exactly one --local flag.")
  }
  if (args.some((a) => a === "--linked" || a === "--project-ref" || a === "--db-url")) {
    fail("Internal error: forbidden remote targeting flags in argv.")
  }

  const result = spawnPnpm(args)

  if (result.error) {
    fail(`Failed to spawn pnpm: ${result.error.message}`)
  }

  if (result.stdout) {
    process.stdout.write(sanitizeCliOutput(result.stdout))
  }
  if (result.stderr) {
    process.stderr.write(sanitizeCliOutput(result.stderr))
  }

  if (result.status !== 0) {
    fail(`supabase db query --local failed with exit code ${result.status}.`)
  }
}

function applyGrantsLocally() {
  const sqlText = readFileSync(sqlPath, "utf8")
  let statements
  try {
    statements = splitGrantStatements(sqlText)
    assertAllowedGrantStatements(statements)
  } catch (err) {
    fail(err instanceof Error ? err.message : String(err))
  }

  console.log(
    `[ppc-test-grants] Guards passed. Applying ${statements.length} GRANT statement(s) via supabase db query --local (one SQL argv each).`,
  )

  for (let i = 0; i < statements.length; i += 1) {
    const stmt = statements[i]
    console.log(
      `[ppc-test-grants] (${i + 1}/${statements.length}) executing single local GRANT…`,
    )
    runLocalQuery(stmt)
  }

  console.log("[ppc-test-grants] Local test grants applied successfully.")
}

assertNoForbiddenArgs(process.argv.slice(2))
assertOptIn()
assertLocalApiUrl()
assertLocalConfig()
assertLocalStackStatus()
applyGrantsLocally()
