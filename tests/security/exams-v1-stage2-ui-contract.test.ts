/**
 * Static contract checks for Exams V1 Stage 2 UI data layer.
 * Ensures student-facing queries never touch answer keys and
 * mutations go through DEFINER RPCs (no direct attempt/answer writes).
 */

import { readFileSync } from "node:fs"
import { join } from "node:path"
import { describe, expect, it } from "vitest"

const ROOT = join(__dirname, "../..")
const QUERIES = join(ROOT, "lib/exams/queries.ts")
const MUTATIONS = join(ROOT, "lib/exams/mutations.ts")
const ACTIONS = join(ROOT, "lib/exams/actions.ts")
const STUDENT_TAKE = join(
  ROOT,
  "components/student/exams/exam-take.tsx",
)

describe("Exams V1 Stage 2 UI security contract (static)", () => {
  const queries = readFileSync(QUERIES, "utf8")
  const mutations = readFileSync(MUTATIONS, "utf8")
  const actions = readFileSync(ACTIONS, "utf8")
  const take = readFileSync(STUDENT_TAKE, "utf8")

  it("student take view query never selects exam_answer_keys", () => {
    const fnStart = queries.indexOf("getStudentExamTakeView")
    expect(fnStart).toBeGreaterThan(-1)
    const slice = queries.slice(fnStart, fnStart + 4500)
    expect(slice).not.toMatch(/exam_answer_keys/)
    expect(slice).not.toMatch(/correct_option_id/)
    expect(slice).not.toMatch(/expected_answer/)
  })

  it("listStudentExams never joins answer keys", () => {
    const fnStart = queries.indexOf("listStudentExams")
    expect(fnStart).toBeGreaterThan(-1)
    const slice = queries.slice(fnStart, fnStart + 2500)
    expect(slice).not.toMatch(/exam_answer_keys/)
  })

  it("student attempt/answer writes use RPCs only", () => {
    expect(mutations).toMatch(/start_or_resume_exam_attempt/)
    expect(mutations).toMatch(/save_exam_answer/)
    expect(mutations).toMatch(/submit_exam_attempt/)
    expect(mutations).not.toMatch(
      /\.from\(\s*["']exam_attempts["']\s*\)\s*\.(insert|update|upsert)/,
    )
    expect(mutations).not.toMatch(
      /\.from\(\s*["']exam_answers["']\s*\)\s*\.(insert|update|upsert)/,
    )
  })

  it("server actions expose start/save/submit without service-role clients", () => {
    expect(actions).toMatch(/startOrResumeExamAttempt/)
    expect(actions).toMatch(/saveExamAnswer/)
    expect(actions).toMatch(/submitExamAttempt/)
    expect(actions).not.toMatch(/createServiceRole|SERVICE_ROLE_KEY|supabaseService/)
    expect(mutations).not.toMatch(/createServiceRole|SERVICE_ROLE_KEY|supabaseService/)
  })

  it("student timer uses server expires_at, not exam_date+start_time", () => {
    expect(take).toMatch(/expiresAt/)
    expect(take).not.toMatch(/exam_date\s*\+/)
    expect(take).toMatch(/submitExamAttempt/)
  })

  it("instructor grading uses grade_exam_answer and finalize_exam_attempt RPCs", () => {
    expect(mutations).toMatch(/grade_exam_answer/)
    expect(mutations).toMatch(/finalize_exam_attempt/)
    expect(actions).toMatch(/gradeExamAnswer/)
    expect(actions).toMatch(/finalizeExamAttempt/)
  })
})
