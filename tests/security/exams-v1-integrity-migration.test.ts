/**
 * Static integrity/security contract checks spanning Exams V1 Stage 1 migrations.
 * Always runnable — no Supabase URL required.
 */

import { readFileSync } from "node:fs"
import { join } from "node:path"
import { describe, expect, it } from "vitest"

const ROOT = join(__dirname, "../..")
const SCHEMA = readFileSync(
  join(ROOT, "supabase/migrations/20261030100000_exams_v1_schema.sql"),
  "utf8",
)
const FNS = readFileSync(
  join(ROOT, "supabase/migrations/20261030100010_exams_v1_functions.sql"),
  "utf8",
)
const RLS = readFileSync(
  join(ROOT, "supabase/migrations/20261030100020_exams_v1_rls_and_grants.sql"),
  "utf8",
)

describe("Exams V1 integrity contracts (static)", () => {
  it("ties attempts to enrolled students and exams to offerings via FKs/triggers", () => {
    expect(SCHEMA).toMatch(/references\s+public\.exams\s*\(\s*id\s*\)/i)
    expect(SCHEMA).toMatch(
      /references\s+public\.student_profiles\s*\(\s*user_id\s*\)/i,
    )
    expect(SCHEMA).toMatch(/enforce_exam_attempt_enrollment_consistency/i)
    expect(SCHEMA).toMatch(/student_enrolled_in_offering|course_enrollments/i)
  })

  it("prevents answer points exceeding question points", () => {
    expect(SCHEMA).toMatch(/awarded_points\s*<=\s*|awarded_points[\s\S]*check/i)
    expect(FNS).toMatch(/awarded_points\s*>\s*v_question\.points/i)
    expect(FNS).toMatch(/final_score\s*\(%\)\s*exceeds\s*exam\s*max_score/i)
  })

  it("marks expired in-progress attempts server-side and blocks further saves", () => {
    expect(FNS).toMatch(/mark_exam_attempt_expired_if_needed/i)
    expect(FNS).toMatch(/status\s*=\s*'expired'/i)
    expect(FNS).toMatch(/now\(\)\s*>=\s*v_row\.expires_at|now\(\)\s*>=\s*v_attempt\.expires_at/i)
    expect(FNS).toMatch(/attempt\s+is\s+not\s+in_progress|not\s+in_progress|expires/i)
  })

  it("requires enrollment before start and refuses non-open exams for new attempts", () => {
    expect(FNS).toMatch(/student_enrolled_in_offering/i)
    expect(FNS).toMatch(/is not open for attempts/i)
    expect(FNS).toMatch(/not available until/i)
    expect(FNS).toMatch(/availability window has ended/i)
  })

  it("keeps submitted attempts immutable for students", () => {
    expect(FNS).toMatch(/cannot be restarted/i)
    expect(FNS).toMatch(/status\s+is\s+distinct\s+from\s+'in_progress'/i)
    expect(FNS).toMatch(/attempt % has expired/i)
  })

  it("auto-grades MCQ/TF and requires manual grading for short_answer/essay before finalize", () => {
    expect(FNS).toMatch(/auto_grade_objective_answers/i)
    expect(FNS).toMatch(/multiple_choice['"]?\s*,\s*['"]?true_false/i)
    expect(FNS).toMatch(/manual grading is only for short_answer and essay/i)
    expect(FNS).toMatch(/still need manual grading/i)
  })

  it("authorizes instructor grading via offering manage helpers", () => {
    expect(FNS).toMatch(/instructor_can_manage_offering/i)
    expect(FNS).toMatch(/students cannot grade exam answers/i)
    expect(FNS).toMatch(/students cannot finalize exam attempts/i)
  })

  it("publishes scores through existing exam_results unique (exam_id, student_id)", () => {
    expect(FNS).toMatch(/insert\s+into\s+public\.exam_results/i)
    expect(FNS).toMatch(/on\s+conflict\s*\(\s*exam_id\s*,\s*student_id\s*\)/i)
  })

  it("locks question/key structure after attempts exist", () => {
    expect(SCHEMA).toMatch(/exam_has_attempts/i)
    expect(SCHEMA).toMatch(/immutable_after_attempts/i)
  })

  it("students have no answer-key policy; instructors/admins do", () => {
    expect(RLS).toMatch(/exam_answer_keys_select_assigned_instructor/i)
    expect(RLS).toMatch(/exam_answer_keys_admin_select/i)
    expect(RLS).not.toMatch(
      /create\s+policy\s+\w*student\w*\s+on\s+public\.exam_answer_keys/i,
    )
  })
})
