/**
 * Static contract checks for Exams V1 scheduling rules migration.
 */

import { readFileSync } from "node:fs"
import { join } from "node:path"
import { describe, expect, it } from "vitest"

const ROOT = join(__dirname, "../..")
const SQL = readFileSync(
  join(ROOT, "supabase/migrations/20261030100030_exams_v1_scheduling_rules.sql"),
  "utf8",
)

describe("Exams V1 scheduling rules migration (static)", () => {
  it("adds CHECK requiring datetime for scheduled and open only", () => {
    expect(SQL).toMatch(/exams_scheduled_open_require_datetime/i)
    expect(SQL).toMatch(/status\s+in\s*\(\s*'draft'\s*,\s*'closed'\s*,\s*'published'\s*,\s*'cancelled'\s*\)/i)
    expect(SQL).toMatch(/exam_date\s+is\s+not\s+null\s+and\s+start_time\s+is\s+not\s+null/i)
  })

  it("backfills only scheduled/open rows missing datetime before adding CHECK", () => {
    expect(SQL).toMatch(
      /update\s+public\.exams[\s\S]*?where\s+status\s+in\s*\(\s*'scheduled'\s*,\s*'open'\s*\)/i,
    )
  })

  it("reasserts start_or_resume requires datetime on open exams", () => {
    expect(SQL).toMatch(
      /create\s+or\s+replace\s+function\s+public\.start_or_resume_exam_attempt/i,
    )
    expect(SQL).toMatch(/missing exam_date\/start_time/i)
    expect(SQL).toMatch(
      /security\s+definer[\s\S]*?set\s+search_path\s+to\s+public\s*,\s*pg_temp/i,
    )
  })

  it("does not recreate CBT tables or drop exams/exam_results", () => {
    expect(SQL).not.toMatch(/create\s+table\s+public\.exam_/i)
    expect(SQL).not.toMatch(/drop\s+table\s+public\.exams\b/i)
    expect(SQL).not.toMatch(/drop\s+table\s+public\.exam_results\b/i)
  })
})
