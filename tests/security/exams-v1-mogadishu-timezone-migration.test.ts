/**
 * Static contract checks for Exams V1 Mogadishu timezone migration.
 */

import { readFileSync } from "node:fs"
import { join } from "node:path"
import { describe, expect, it } from "vitest"

const ROOT = join(__dirname, "../..")
const SQL = readFileSync(
  join(ROOT, "supabase/migrations/20261030100050_exams_v1_mogadishu_timezone.sql"),
  "utf8",
)
const FIXED = readFileSync(
  join(ROOT, "supabase/migrations/20261030100040_exams_v1_fixed_closing_time.sql"),
  "utf8",
)

describe("Exams V1 Mogadishu timezone migration (static)", () => {
  it("replaces exam_window_opens_at to use Africa/Mogadishu", () => {
    expect(SQL).toMatch(
      /create\s+or\s+replace\s+function\s+public\.exam_window_opens_at\s*\(\s*p_exam\s+public\.exams\s*\)/i,
    )
    expect(SQL).toMatch(/at\s+time\s+zone\s+'Africa\/Mogadishu'/i)
    expect(SQL).not.toMatch(/at\s+time\s+zone\s+'UTC'/i)
  })

  it("preserves immutable, search_path, null handling, and grants", () => {
    expect(SQL).toMatch(/\bimmutable\b/i)
    expect(SQL).toMatch(/set\s+search_path\s+to\s+public\s*,\s*pg_temp/i)
    expect(SQL).toMatch(/exam_date\s+is\s+not\s+null\s+and\s+[\s\S]*start_time\s+is\s+not\s+null/i)
    expect(SQL).toMatch(/else\s+null/i)
    expect(SQL).toMatch(
      /revoke\s+all\s+on\s+function\s+public\.exam_window_opens_at\(public\.exams\)\s+from\s+public/i,
    )
    expect(SQL).toMatch(
      /grant\s+execute\s+on\s+function\s+public\.exam_window_opens_at\(public\.exams\)\s+to\s+authenticated\s*,\s*service_role/i,
    )
  })

  it("does not rewrite exam rows or recreate CBT tables", () => {
    expect(SQL).not.toMatch(/update\s+public\.exams/i)
    expect(SQL).not.toMatch(/create\s+table/i)
    expect(SQL).not.toMatch(/drop\s+table/i)
  })

  it("leaves fixed closing-time logic in 100040 untouched", () => {
    expect(FIXED).toMatch(/least\s*\(/i)
    expect(FIXED).toMatch(/v_closes_at/i)
    expect(FIXED).toMatch(/exam_window_opens_at/i)
    expect(SQL).not.toMatch(/start_or_resume_exam_attempt/i)
  })
})
