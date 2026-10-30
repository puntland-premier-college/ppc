/**
 * Static contract for Exams V1 internal helper grant hardening.
 */

import { readFileSync } from "node:fs"
import { join } from "node:path"
import { describe, expect, it } from "vitest"

const ROOT = join(__dirname, "../..")
const SQL_PATH = join(
  ROOT,
  "supabase/migrations/20261030110000_exams_v1_internal_helpers_grant_hardening.sql",
)

describe("Exams V1 internal helpers grant hardening (static)", () => {
  const sql = readFileSync(SQL_PATH, "utf8")

  it("revokes EXECUTE from PUBLIC, anon, and authenticated on both helpers", () => {
    expect(sql).toMatch(
      /revoke\s+all\s+on\s+function\s+public\.mark_exam_attempt_expired_if_needed\(\s*uuid\s*\)\s+from\s+public\s*,\s*anon\s*,\s*authenticated/i,
    )
    expect(sql).toMatch(
      /revoke\s+all\s+on\s+function\s+public\.auto_grade_objective_answers\(\s*uuid\s*\)\s+from\s+public\s*,\s*anon\s*,\s*authenticated/i,
    )
  })

  it("does not redefine helpers or alter public RPC grants", () => {
    expect(sql).not.toMatch(/create\s+or\s+replace\s+function/i)
    expect(sql).not.toMatch(/grant\s+execute/i)
    expect(sql).not.toMatch(/alter\s+table/i)
    expect(sql).not.toMatch(/create\s+policy/i)
    expect(sql).not.toMatch(
      /(?:grant|revoke|create|replace|alter).{0,80}(?:start_or_resume_exam_attempt|save_exam_answer|submit_exam_attempt|grade_exam_answer|finalize_exam_attempt)/i,
    )
  })
})

