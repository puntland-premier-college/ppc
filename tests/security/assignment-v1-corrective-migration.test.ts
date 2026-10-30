/**
 * Static contract checks for Assignment V1 Stage 1 corrective migration.
 * Always runnable — no Supabase URL, JWT, or service-role required.
 */

import { readFileSync } from "node:fs"
import { join } from "node:path"
import { describe, expect, it } from "vitest"

const ROOT = join(__dirname, "../..")
const CORRECTIVE = join(
  ROOT,
  "supabase/migrations/20261030070000_assignment_v1_rpc_only_submit_and_grade.sql",
)
const LOCAL_GRANTS = join(
  ROOT,
  "tests/security/fixtures/apply-local-test-grants.sql",
)

describe("Assignment V1 corrective migration contract (static)", () => {
  const sql = readFileSync(CORRECTIVE, "utf8")
  const grants = readFileSync(LOCAL_GRANTS, "utf8")

  it("revokes authenticated INSERT on submissions including column grants (P1)", () => {
    expect(sql).toMatch(
      /revoke\s+insert\s+on\s+table\s+public\.submissions\s+from\s+authenticated/i,
    )
    expect(sql).toMatch(
      /revoke\s+insert\s*\(\s*assignment_id\s*,[\s\S]*?submitted_at\s*\)\s+on\s+table\s+public\.submissions\s+from\s+authenticated/i,
    )
  })

  it("revokes authenticated table-level and column-level UPDATE (P2)", () => {
    expect(sql).toMatch(
      /revoke\s+update\s+on\s+table\s+public\.submissions\s+from\s+authenticated/i,
    )
    expect(sql).toMatch(/revoke\s+update\s*\(\s*score\s*,/i)
    expect(sql).toMatch(/graded_by/i)
    expect(sql).toMatch(
      /revoke\s+update\s*\([\s\S]*?\bstatus\b[\s\S]*?\bsubmitted_at\b[\s\S]*?\)\s+on\s+table\s+public\.submissions\s+from\s+authenticated/i,
    )
  })

  it("re-grants content UPDATE columns only (text_content, file_url)", () => {
    expect(sql).toMatch(
      /grant\s+update\s*\(\s*text_content\s*,\s*file_url\s*\)/i,
    )
  })

  it("hardens DEFINER search_path to public, pg_temp", () => {
    expect(sql).toMatch(
      /create_assignment_submission[\s\S]*?set\s+search_path\s+to\s+public\s*,\s*pg_temp/i,
    )
    expect(sql).toMatch(
      /grade_assignment_submission[\s\S]*?set\s+search_path\s+to\s+public\s*,\s*pg_temp/i,
    )
  })

  it("does not recreate tables or drop submission data", () => {
    expect(sql).not.toMatch(/create\s+table\s+public\.submissions/i)
    expect(sql).not.toMatch(/drop\s+table\s+public\.submissions/i)
    expect(sql).not.toMatch(/delete\s+from\s+public\.submissions/i)
    expect(sql).not.toMatch(/truncate\s+public\.submissions/i)
  })

  it("local test grants mirror RPC-only INSERT and content-only UPDATE", () => {
    expect(grants).toMatch(
      /revoke\s+insert\s+on\s+table\s+public\.submissions\s+from\s+authenticated/i,
    )
    expect(grants).toMatch(
      /grant\s+update\s*\(\s*text_content\s*,\s*file_url\s*\)/i,
    )
    expect(grants).not.toMatch(
      /grant\s+insert\s*,\s*update\s+on\s+table\s+public\.submissions/i,
    )
  })
})
