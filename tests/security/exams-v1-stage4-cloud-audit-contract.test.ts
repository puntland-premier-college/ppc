/**
 * Stage 4 — static documentation of cloud audit blockers and required fixtures.
 * Does NOT execute cloud JWT tests (no isolated accounts; no unapproved writes).
 */

import { readFileSync } from "node:fs"
import { join } from "node:path"
import { describe, expect, it } from "vitest"

const ROOT = join(__dirname, "../..")
const FNS = join(ROOT, "supabase/migrations/20261030100010_exams_v1_functions.sql")

describe("Exams V1 Stage 4 cloud audit contract (static)", () => {
  const sql = readFileSync(FNS, "utf8")

  it("documents internal helpers as not intended for authenticated EXECUTE", () => {
    expect(sql).toMatch(
      /revoke\s+all\s+on\s+function\s+public\.mark_exam_attempt_expired_if_needed\(uuid\)\s+from\s+public/i,
    )
    expect(sql).toMatch(
      /revoke\s+all\s+on\s+function\s+public\.auto_grade_objective_answers\(uuid\)\s+from\s+public/i,
    )
    // Intended: helpers are called only from other DEFINER RPCs.
    // Cloud audit (2026-10-30) found anon+authenticated still have EXECUTE —
    // a forward-only grants hardening migration is required before production.
    expect(sql).toMatch(/Not granted to authenticated/i)
  })

  it("student/instructor RPCs explicitly grant authenticated and revoke anon", () => {
    for (const name of [
      "start_or_resume_exam_attempt",
      "save_exam_answer",
      "submit_exam_attempt",
      "grade_exam_answer",
      "finalize_exam_attempt",
    ]) {
      expect(sql).toMatch(
        new RegExp(
          `revoke\\s+all\\s+on\\s+function\\s+public\\.${name}[\\s\\S]*?from\\s+anon`,
          "i",
        ),
      )
      expect(sql).toMatch(
        new RegExp(
          `grant\\s+execute\\s+on\\s+function\\s+public\\.${name}[\\s\\S]*?to\\s+authenticated`,
          "i",
        ),
      )
    }
  })
})
