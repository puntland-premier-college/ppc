/**
 * Static contract checks for Exams V1 fixed closing-time migration.
 * Always runnable — no Supabase / cloud required.
 */

import { readFileSync } from "node:fs"
import { join } from "node:path"
import { describe, expect, it } from "vitest"

const ROOT = join(__dirname, "../..")
const SQL = readFileSync(
  join(ROOT, "supabase/migrations/20261030100040_exams_v1_fixed_closing_time.sql"),
  "utf8",
)
const PRIOR = readFileSync(
  join(ROOT, "supabase/migrations/20261030100030_exams_v1_scheduling_rules.sql"),
  "utf8",
)

describe("Exams V1 fixed closing time migration (static)", () => {
  it("is a forward-only replace of start_or_resume_exam_attempt", () => {
    expect(SQL).toMatch(
      /create\s+or\s+replace\s+function\s+public\.start_or_resume_exam_attempt\s*\(\s*p_exam_id\s+uuid\s*\)/i,
    )
    expect(SQL).toMatch(/security\s+definer/i)
    expect(SQL).toMatch(/set\s+search_path\s+to\s+public\s*,\s*pg_temp/i)
    expect(SQL).not.toMatch(/create\s+table/i)
    expect(SQL).not.toMatch(/drop\s+table/i)
  })

  it("sets expires_at using LEAST(started + duration, open + duration)", () => {
    expect(SQL).toMatch(/v_closes_at\s*:=/i)
    expect(SQL).toMatch(
      /least\s*\(\s*v_now\s*\+\s*make_interval\(\s*mins\s*=>\s*v_duration\s*\)\s*,\s*v_closes_at\s*\)/i,
    )
  })

  it("rejects starts at or after the official closing time", () => {
    expect(SQL).toMatch(/v_now\s*>=\s*v_closes_at/i)
    expect(SQL).toMatch(/availability window has ended/i)
  })

  it("preserves resume without rewriting expires_at", () => {
    expect(SQL).toMatch(/mark_exam_attempt_expired_if_needed/i)
    expect(SQL).toMatch(/if\s+v_row\.status\s*=\s*'in_progress'\s+then\s+return\s+v_row/i)
    // No UPDATE of expires_at on resume path
    expect(SQL).not.toMatch(
      /update\s+public\.exam_attempts[\s\S]*expires_at\s*=/i,
    )
  })

  it("keeps concurrency and auth guards", () => {
    expect(SQL).toMatch(/pg_advisory_xact_lock/i)
    expect(SQL).toMatch(/unique_violation/i)
    expect(SQL).toMatch(/student_enrolled_in_offering/i)
    expect(SQL).toMatch(/only students can start or resume/i)
  })

  it("does not alter exam_window_opens_at timezone semantics", () => {
    expect(SQL).not.toMatch(/create\s+or\s+replace\s+function\s+public\.exam_window_opens_at/i)
    expect(SQL).not.toMatch(/Africa\/Mogadishu/i)
    expect(PRIOR).toMatch(/start_or_resume_exam_attempt/i)
  })

  it("ensures expires_at is strictly after started_at (boundary guard)", () => {
    expect(SQL).toMatch(/v_expires_at\s*<=\s*v_now/i)
  })
})
