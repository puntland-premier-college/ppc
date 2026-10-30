/**
 * Static contract checks for Exams V1 Stage 1 schema migration.
 * Always runnable — no Supabase URL required.
 */

import { readFileSync } from "node:fs"
import { join } from "node:path"
import { describe, expect, it } from "vitest"

const ROOT = join(__dirname, "../..")
const SCHEMA = join(
  ROOT,
  "supabase/migrations/20261030100000_exams_v1_schema.sql",
)

describe("Exams V1 schema migration contract (static)", () => {
  const sql = readFileSync(SCHEMA, "utf8")

  it("creates CBT tables without recreating exams or exam_results", () => {
    expect(sql).toMatch(/create\s+table\s+public\.exam_questions/i)
    expect(sql).toMatch(/create\s+table\s+public\.exam_options/i)
    expect(sql).toMatch(/create\s+table\s+public\.exam_answer_keys/i)
    expect(sql).toMatch(/create\s+table\s+public\.exam_attempts/i)
    expect(sql).toMatch(/create\s+table\s+public\.exam_answers/i)
    expect(sql).not.toMatch(/create\s+table\s+public\.exams\b/i)
    expect(sql).not.toMatch(/create\s+table\s+public\.exam_results\b/i)
    expect(sql).not.toMatch(/drop\s+table\s+public\.exams\b/i)
    expect(sql).not.toMatch(/drop\s+table\s+public\.exam_results\b/i)
  })

  it("supports the four approved question types", () => {
    expect(sql).toMatch(/multiple_choice/)
    expect(sql).toMatch(/true_false/)
    expect(sql).toMatch(/short_answer/)
    expect(sql).toMatch(/essay/)
  })

  it("enforces one attempt per student per exam", () => {
    expect(sql).toMatch(
      /constraint\s+exam_attempts_exam_student_key\s+unique\s*\(\s*exam_id\s*,\s*student_id\s*\)/i,
    )
    // No max_attempts column definition (comments may mention the decision)
    const ddlOnly = sql.replace(/--[^\n]*/g, "").replace(/\/\*[\s\S]*?\*\//g, "")
    expect(ddlOnly).not.toMatch(/\bmax_attempts\b/i)
  })

  it("enforces one answer per question per attempt", () => {
    expect(sql).toMatch(
      /constraint\s+exam_answers_attempt_question_key\s+unique\s*\(\s*attempt_id\s*,\s*question_id\s*\)/i,
    )
  })

  it("keeps answer keys in a dedicated table and enables RLS", () => {
    expect(sql).toMatch(/create\s+table\s+public\.exam_answer_keys/i)
    expect(sql).toMatch(
      /alter\s+table\s+public\.exam_answer_keys\s+enable\s+row\s+level\s+security/i,
    )
    expect(sql).toMatch(
      /revoke\s+all\s+on\s+table\s+public\.exam_answer_keys\s+from\s+anon,\s*authenticated/i,
    )
  })

  it("locks exam structure after attempts exist", () => {
    expect(sql).toMatch(/enforce_exam_structure_immutable_after_attempts/i)
    expect(sql).toMatch(/exam_questions_immutable_after_attempts/i)
    expect(sql).toMatch(/exams_meta_immutable_after_attempts/i)
  })

  it("enforces enrollment consistency on attempts", () => {
    expect(sql).toMatch(/enforce_exam_attempt_enrollment_consistency/i)
  })

  it("does not invent unrelated exam_submissions table", () => {
    expect(sql).not.toMatch(/exam_submissions/)
  })
})
