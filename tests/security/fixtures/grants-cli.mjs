/**
 * Pure helpers for local-only grant application.
 * No database I/O. Safe to unit-test.
 */

/**
 * Strip line comments and split into single GRANT statements.
 * The grants file is comment + GRANT statements only (no dollar-quoting).
 */
export function splitGrantStatements(sqlText) {
  const withoutLineComments = sqlText
    .split(/\r?\n/)
    .map((line) => {
      const trimmed = line.trim()
      if (trimmed.startsWith("--")) return ""
      const commentIdx = line.indexOf("--")
      if (commentIdx === -1) return line
      return line.slice(0, commentIdx)
    })
    .join("\n")

  return withoutLineComments
    .split(";")
    .map((part) => part.trim())
    .filter((part) => part.length > 0)
}

/**
 * Validate that every statement is an allowed GRANT for the local harness.
 * Throws Error on violation (caller maps to fail-closed exit).
 */
export function assertAllowedGrantStatements(statements) {
  if (statements.length === 0) {
    throw new Error("No GRANT statements found in apply-local-test-grants.sql.")
  }

  for (const stmt of statements) {
    if (!/^grant\s+/i.test(stmt)) {
      throw new Error(
        `Refusing unexpected non-GRANT statement in grants file: ${stmt.slice(0, 80)}…`,
      )
    }
    if (/\bto\s+anon\b/i.test(stmt)) {
      throw new Error("Refusing GRANT to anon in grants file.")
    }
    if (/\bdelete\b/i.test(stmt)) {
      throw new Error("Refusing DELETE privilege in grants file.")
    }
    if (
      /\b(fee_structures|invoices|payments|payment_transactions|receipts)\b/i.test(
        stmt,
      )
    ) {
      throw new Error("Refusing finance-table GRANT in grants file.")
    }
  }
}

/**
 * Build argv for: supabase db query --local <sql>
 * The complete SQL string must be exactly one trailing positional argument.
 */
export function buildLocalQueryArgs(sql) {
  if (typeof sql !== "string" || sql.trim().length === 0) {
    throw new Error("SQL statement must be a non-empty string.")
  }
  if (sql.includes(";")) {
    throw new Error("Refusing multi-statement SQL in a single db query invocation.")
  }

  return ["dlx", "supabase@latest", "db", "query", "--local", sql]
}

/** Build argv for local supabase status (env output). */
export function buildLocalStatusArgs() {
  return ["dlx", "supabase@latest", "status", "-o", "env"]
}

/**
 * Quote one argv token for cmd.exe when shell:true is required on Windows.
 * Keeps GRANT strings with spaces as a single shell word.
 */
export function quoteArgForWindowsCmd(arg) {
  const value = String(arg)
  if (!/[ \t"]/.test(value)) {
    return value
  }
  return `"${value.replace(/"/g, '\\"')}"`
}

/**
 * Prepare pnpm spawn for cross-platform use.
 * Windows: .cmd shims need shell:true; quote args that contain spaces.
 * Unix: shell:false with raw argv.
 */
export function preparePnpmSpawn(args) {
  if (process.platform === "win32") {
    return {
      command: "pnpm",
      args: args.map(quoteArgForWindowsCmd),
      shell: true,
    }
  }
  return {
    command: "pnpm",
    args,
    shell: false,
  }
}

/**
 * Parse and validate local supabase status -o env output.
 * Ensures API is loopback:54321 and DB is loopback:54322.
 * Throws Error if invalid.
 */
export function parseLocalSupabaseStatusEnv(output) {
  const text = String(output ?? "")
  const lines = text.split(/\r?\n/)

  const apiLine = lines.find((line) => line.startsWith("API_URL="))
  if (!apiLine) {
    throw new Error("Could not read API_URL from local supabase status.")
  }

  const apiUrl = apiLine.slice("API_URL=".length).trim().replace(/^"|"$/g, "")
  let apiParsed
  try {
    apiParsed = new URL(apiUrl)
  } catch {
    throw new Error("Local supabase status returned an unparseable API_URL.")
  }

  if (
    (apiParsed.hostname !== "127.0.0.1" && apiParsed.hostname !== "localhost") ||
    apiParsed.port !== "54321"
  ) {
    throw new Error(
      "Local supabase status API_URL is not loopback:54321. Refusing to apply grants.",
    )
  }

  const dbLine = lines.find((line) => line.startsWith("DB_URL="))
  if (!dbLine) {
    throw new Error("Could not read DB_URL from local supabase status.")
  }

  const dbUrl = dbLine.slice("DB_URL=".length).trim().replace(/^"|"$/g, "")
  let dbParsed
  try {
    dbParsed = new URL(dbUrl)
  } catch {
    throw new Error("Local supabase status returned an unparseable DB_URL.")
  }

  if (
    dbParsed.protocol !== "postgresql:" &&
    dbParsed.protocol !== "postgres:"
  ) {
    throw new Error("Local DB_URL must be a postgres URL.")
  }
  if (
    (dbParsed.hostname !== "127.0.0.1" && dbParsed.hostname !== "localhost") ||
    dbParsed.port !== "54322"
  ) {
    throw new Error(
      "Local supabase status DB_URL is not loopback:54322. Refusing to apply grants.",
    )
  }
  if (!dbParsed.pathname.includes("postgres")) {
    throw new Error("Local DB_URL database name must include postgres.")
  }

  return {
    apiUrl: `http://${apiParsed.hostname}:54321`,
    dbHost: dbParsed.hostname,
    dbPort: dbParsed.port,
  }
}
