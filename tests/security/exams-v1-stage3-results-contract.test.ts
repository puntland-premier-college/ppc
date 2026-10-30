/**
 * Static contract checks for Exams V1 Stage 3 — results, reporting, lifecycle UI.
 */

import { readFileSync } from "node:fs"
import { join } from "node:path"
import { describe, expect, it } from "vitest"

const ROOT = join(__dirname, "../..")
const ADMIN_EXAMS = join(ROOT, "lib/admin/exams.ts")
const QUERIES = join(ROOT, "lib/exams/queries.ts")
const MUTATIONS = join(ROOT, "lib/exams/mutations.ts")
const RESULTS_UI = join(ROOT, "components/student/results.tsx")
const TAKE_UI = join(ROOT, "components/student/exams/exam-take.tsx")
const DETAIL_UI = join(ROOT, "components/instructor/exams/exam-details.tsx")
const SUBMISSIONS_UI = join(
  ROOT,
  "components/instructor/exams/exam-submissions.tsx",
)

describe("Exams V1 Stage 3 results & reporting contract (static)", () => {
  const adminExams = readFileSync(ADMIN_EXAMS, "utf8")
  const queries = readFileSync(QUERIES, "utf8")
  const mutations = readFileSync(MUTATIONS, "utf8")
  const resultsUi = readFileSync(RESULTS_UI, "utf8")
  const takeUi = readFileSync(TAKE_UI, "utf8")
  const detailUi = readFileSync(DETAIL_UI, "utf8")
  const submissionsUi = readFileSync(SUBMISSIONS_UI, "utf8")

  it("student published results query filters status=published only", () => {
    const start = adminExams.indexOf("listStudentPublishedExamResults")
    expect(start).toBeGreaterThan(-1)
    const slice = adminExams.slice(start, start + 3500)
    expect(slice).toMatch(/\.eq\(\s*["']status["']\s*,\s*["']published["']\s*\)/)
    expect(slice).not.toMatch(/exam_answer_keys/)
    expect(slice).toMatch(/percentage/)
    expect(slice).toMatch(/semesterName/)
  })

  it("student results UI shows marks, percentage, and feedback without answer keys", () => {
    expect(resultsUi).toMatch(/percentage/)
    expect(resultsUi).toMatch(/remarks/)
    expect(resultsUi).toMatch(/maxScore/)
    expect(resultsUi).not.toMatch(/exam_answer_keys|correctOption|answer key/i)
  })

  it("instructor exam stats are derived from authorized attempts/enrollments", () => {
    expect(queries).toMatch(/loadInstructorExamStats/)
    expect(queries).toMatch(/enrolledCount/)
    expect(queries).toMatch(/averageScore/)
    expect(queries).toMatch(/highestScore/)
    expect(queries).toMatch(/lowestScore/)
    expect(detailUi).toMatch(/exam\.stats/)
    expect(submissionsUi).toMatch(/stats\.enrolledCount|stats\.averageScore/)
  })

  it("student take UI guards double submit and flushes pending saves before submit", () => {
    expect(takeUi).toMatch(/submittingRef/)
    expect(takeUi).toMatch(/flushPendingAnswers|flushRegistry/)
    expect(takeUi).toMatch(/canStart/)
    expect(takeUi).toMatch(/expiresAt/)
  })

  it("submit mutation softens duplicate/already-submitted errors", () => {
    const start = mutations.indexOf("runSubmitExamAttempt")
    expect(start).toBeGreaterThan(-1)
    const slice = mutations.slice(start, start + 1800)
    expect(slice).toMatch(/already submitted|can no longer be changed/i)
  })

  it("student take view never selects answer keys", () => {
    const start = queries.indexOf("getStudentExamTakeView")
    expect(start).toBeGreaterThan(-1)
    const slice = queries.slice(start, start + 5000)
    expect(slice).not.toMatch(/exam_answer_keys/)
    expect(slice).toMatch(/resultRemarks/)
    expect(slice).toMatch(/canStart/)
  })
})
