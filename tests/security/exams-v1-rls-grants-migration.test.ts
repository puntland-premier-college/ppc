/**
 * Static contract checks for Exams V1 Stage 1 RLS + grants migration.
 */

import { readFileSync } from "node:fs"
import { join } from "node:path"
import { describe, expect, it } from "vitest"

const ROOT = join(__dirname, "../..")
const RLS = join(
  ROOT,
  "supabase/migrations/20261030100020_exams_v1_rls_and_grants.sql",
)
const LOCAL_GRANTS = join(
  ROOT,
  "tests/security/fixtures/apply-local-test-grants.sql",
)

describe("Exams V1 RLS and grants migration contract (static)", () => {
  const sql = readFileSync(RLS, "utf8")
  const grants = readFileSync(LOCAL_GRANTS, "utf8")

  it("never creates a student SELECT policy on exam_answer_keys", () => {
    expect(sql).not.toMatch(
      /create\s+policy\s+\w*student\w*\s+on\s+public\.exam_answer_keys/i,
    )
    expect(sql).toMatch(/exam_answer_keys_select_assigned_instructor/i)
    expect(sql).toMatch(/exam_answer_keys_admin_select/i)
  })

  it("allows students to select questions and options without keys", () => {
    expect(sql).toMatch(/exam_questions_select_enrolled_student/i)
    expect(sql).toMatch(/exam_options_select_enrolled_student/i)
  })

  it("allows students to select only their own attempts and answers", () => {
    expect(sql).toMatch(/exam_attempts_select_own_student/i)
    expect(sql).toMatch(/exam_answers_select_own_student/i)
    expect(sql).toMatch(/student_id\s*=\s*auth\.uid\(\)/i)
  })

  it("does not grant authenticated INSERT/UPDATE on attempts or answers", () => {
    expect(sql).not.toMatch(
      /grant\s+insert\b[\s\S]*?on\s+table\s+public\.exam_attempts/i,
    )
    expect(sql).not.toMatch(
      /grant\s+update\b[\s\S]*?on\s+table\s+public\.exam_attempts/i,
    )
    expect(sql).not.toMatch(
      /grant\s+insert\b[\s\S]*?on\s+table\s+public\.exam_answers/i,
    )
    expect(sql).not.toMatch(
      /grant\s+update\b[\s\S]*?on\s+table\s+public\.exam_answers/i,
    )
    expect(sql).toMatch(
      /no INSERT\/UPDATE\/DELETE grants on exam_attempts or exam_answers/i,
    )
  })

  it("preserves existing exams and exam_results policy names (does not drop them)", () => {
    expect(sql).not.toMatch(/drop\s+policy\s+if\s+exists\s+exams_select_/i)
    expect(sql).not.toMatch(/drop\s+policy\s+if\s+exists\s+exam_results_/i)
  })

  it("local test grants include new exam CBT SELECT privileges", () => {
    expect(grants).toMatch(
      /grant\s+select\s+on\s+table\s+public\.exam_questions\s+to\s+authenticated/i,
    )
    expect(grants).toMatch(
      /grant\s+select\s+on\s+table\s+public\.exam_options\s+to\s+authenticated/i,
    )
    expect(grants).toMatch(
      /grant\s+select\s+on\s+table\s+public\.exam_attempts\s+to\s+authenticated/i,
    )
    expect(grants).toMatch(
      /grant\s+select\s+on\s+table\s+public\.exam_answers\s+to\s+authenticated/i,
    )
    expect(grants).toMatch(
      /grant\s+select\s+on\s+table\s+public\.exam_answer_keys\s+to\s+authenticated/i,
    )
  })

  it("local test grants omit authenticated writes on attempts and answers", () => {
    expect(grants).toMatch(
      /exam_attempts\s*\/\s*exam_answers:\s*no\s+authenticated\s+INSERT\/UPDATE/i,
    )
    expect(grants).not.toMatch(
      /grant\s+(insert|update|delete)\b[\s\S]{0,40}exam_attempts\s+to\s+authenticated/i,
    )
    expect(grants).not.toMatch(
      /grant\s+(insert|update|delete)\b[\s\S]{0,40}exam_answers\s+to\s+authenticated/i,
    )
  })
})
