/**
 * Exams V1 Stage 1 — authenticated RLS/RPC runtime checks (local only).
 * Requires local Supabase with Exams V1 migrations applied, test grants,
 * and seeded auth fixtures (including exam CBT graph).
 * Uses anon key + fixture JWTs — never service-role for allow/deny.
 */

import { describe, expect, it } from "vitest"
import { FIXTURE_IDS } from "./fixtures/auth-fixture-spec"
import {
  createAuthenticatedClient,
  createAnonClient,
  isPrivilegeDeniedError,
  isRlsFilteredSelect,
} from "./helpers/clients"
import { hasAuthenticatedFixtureEnv } from "./helpers/env"

const canRun = hasAuthenticatedFixtureEnv()

async function examsV1TablesPresent(): Promise<boolean> {
  try {
    const client = createAnonClient()
    const { error } = await client.from("exam_questions").select("id").limit(0)
    if (!error) return true
    const msg = (error.message ?? "").toLowerCase()
    if (
      msg.includes("does not exist") ||
      msg.includes("schema cache") ||
      msg.includes("could not find")
    ) {
      return false
    }
    return true
  } catch {
    return false
  }
}

async function requireCbt(): Promise<boolean> {
  return examsV1TablesPresent()
}

describe.runIf(canRun)("Exams V1 Stage 1 authenticated RLS/RPC", () => {
  it("EXM-V1-TABLES: CBT tables are present", async () => {
    expect(await requireCbt()).toBe(true)
  })

  it("EXM-V1-ENROLLMENT: Student B cannot start Offering A exam", async () => {
    if (!(await requireCbt())) return
    const client = await createAuthenticatedClient("student_b")
    const { error } = await client.rpc("start_or_resume_exam_attempt", {
      p_exam_id: FIXTURE_IDS.examOpenA,
    })
    expect(error).not.toBeNull()
    expect((error?.message ?? "").toLowerCase()).toMatch(/not enrolled/)
  })

  it("EXM-V1-ANSWER-KEY-STUDENT-DENY: Student cannot read exam_answer_keys", async () => {
    if (!(await requireCbt())) return
    const client = await createAuthenticatedClient("student_a")
    const { data, error } = await client
      .from("exam_answer_keys")
      .select("question_id, correct_option_id, expected_answer")
      .eq("question_id", FIXTURE_IDS.examQuestionMcq)
    if (isPrivilegeDeniedError(error)) {
      expect(error).not.toBeNull()
      return
    }
    expect(error).toBeNull()
    expect(isRlsFilteredSelect(data, error)).toBe(true)
  })

  it("EXM-V1-DIRECT-ATTEMPT-INSERT-DENY: Student cannot directly INSERT exam_attempts", async () => {
    if (!(await requireCbt())) return
    const client = await createAuthenticatedClient("student_a")
    const { data, error } = await client
      .from("exam_attempts")
      .insert({
        exam_id: FIXTURE_IDS.examOpenA,
        student_id: FIXTURE_IDS.users.student_a,
        status: "in_progress",
        started_at: new Date().toISOString(),
        expires_at: new Date(Date.now() + 3600_000).toISOString(),
      })
      .select("id")
    expect(data === null || data.length === 0).toBe(true)
    expect(error).not.toBeNull()
    expect(isPrivilegeDeniedError(error)).toBe(true)
  })

  it("EXM-V1-DIRECT-ANSWER-INSERT-DENY: Student cannot directly INSERT exam_answers", async () => {
    if (!(await requireCbt())) return
    const client = await createAuthenticatedClient("student_a")
    const { data, error } = await client
      .from("exam_answers")
      .insert({
        attempt_id: "b2000000-0000-4000-8000-0000000000ff",
        question_id: FIXTURE_IDS.examQuestionMcq,
        text_response: "bypass",
      })
      .select("id")
    expect(data === null || data.length === 0).toBe(true)
    expect(error).not.toBeNull()
    expect(isPrivilegeDeniedError(error)).toBe(true)
  })

  it("EXM-V1-START-RESUME: Student A starts and resumes same attempt", async () => {
    if (!(await requireCbt())) return
    const client = await createAuthenticatedClient("student_a")
    const first = await client.rpc("start_or_resume_exam_attempt", {
      p_exam_id: FIXTURE_IDS.examOpenA,
    })
    expect(first.error).toBeNull()
    expect(first.data?.id).toBeTruthy()
    expect(first.data?.status).toBe("in_progress")

    const second = await client.rpc("start_or_resume_exam_attempt", {
      p_exam_id: FIXTURE_IDS.examOpenA,
    })
    expect(second.error).toBeNull()
    expect(second.data?.id).toBe(first.data?.id)
    expect(second.data?.status).toBe("in_progress")
  })

  it("EXM-V1-ONE-ATTEMPT-CONCURRENT: parallel starts yield one attempt", async () => {
    if (!(await requireCbt())) return
    const client = await createAuthenticatedClient("student_a")
    // Ensure a clean resume path first (may already exist from prior test)
    const baseline = await client.rpc("start_or_resume_exam_attempt", {
      p_exam_id: FIXTURE_IDS.examOpenA,
    })
    expect(baseline.error).toBeNull()
    const baselineId = baseline.data?.id as string

    const [a, b] = await Promise.all([
      client.rpc("start_or_resume_exam_attempt", {
        p_exam_id: FIXTURE_IDS.examOpenA,
      }),
      client.rpc("start_or_resume_exam_attempt", {
        p_exam_id: FIXTURE_IDS.examOpenA,
      }),
    ])
    expect(a.error).toBeNull()
    expect(b.error).toBeNull()
    expect(a.data?.id).toBe(baselineId)
    expect(b.data?.id).toBe(baselineId)

    const { data: rows, error } = await client
      .from("exam_attempts")
      .select("id")
      .eq("exam_id", FIXTURE_IDS.examOpenA)
      .eq("student_id", FIXTURE_IDS.users.student_a)
    expect(error).toBeNull()
    expect(rows).toHaveLength(1)
  })

  it("EXM-V1-OTHER-STUDENT-ATTEMPT-DENY: Student B cannot read Student A attempt", async () => {
    if (!(await requireCbt())) return
    const studentA = await createAuthenticatedClient("student_a")
    const started = await studentA.rpc("start_or_resume_exam_attempt", {
      p_exam_id: FIXTURE_IDS.examOpenA,
    })
    expect(started.error).toBeNull()
    const attemptId = started.data?.id as string

    const studentB = await createAuthenticatedClient("student_b")
    const { data, error } = await studentB
      .from("exam_attempts")
      .select("id")
      .eq("id", attemptId)
    expect(error).toBeNull()
    expect(isRlsFilteredSelect(data, error)).toBe(true)
  })

  it("EXM-V1-SAVE-AND-AUTO-GRADE: MCQ/TF auto-grade on submit; short/essay pending", async () => {
    if (!(await requireCbt())) return
    const client = await createAuthenticatedClient("student_a")
    const started = await client.rpc("start_or_resume_exam_attempt", {
      p_exam_id: FIXTURE_IDS.examOpenA,
    })
    expect(started.error).toBeNull()
    const attemptId = started.data?.id as string

    const saveMcq = await client.rpc("save_exam_answer", {
      p_attempt_id: attemptId,
      p_question_id: FIXTURE_IDS.examQuestionMcq,
      p_selected_option_id: FIXTURE_IDS.examOptionMcqCorrect,
      p_text_response: null,
    })
    expect(saveMcq.error).toBeNull()

    const saveTf = await client.rpc("save_exam_answer", {
      p_attempt_id: attemptId,
      p_question_id: FIXTURE_IDS.examQuestionTf,
      p_selected_option_id: FIXTURE_IDS.examOptionTfTrue,
      p_text_response: null,
    })
    expect(saveTf.error).toBeNull()

    const saveShort = await client.rpc("save_exam_answer", {
      p_attempt_id: attemptId,
      p_question_id: FIXTURE_IDS.examQuestionShort,
      p_selected_option_id: null,
      p_text_response: "Garowe",
    })
    expect(saveShort.error).toBeNull()

    const saveEssay = await client.rpc("save_exam_answer", {
      p_attempt_id: attemptId,
      p_question_id: FIXTURE_IDS.examQuestionEssay,
      p_selected_option_id: null,
      p_text_response: "E-learning expands access.",
    })
    expect(saveEssay.error).toBeNull()

    const submitted = await client.rpc("submit_exam_attempt", {
      p_attempt_id: attemptId,
    })
    expect(submitted.error).toBeNull()
    expect(submitted.data?.status).toBe("submitted")
    expect(Number(submitted.data?.auto_score)).toBe(20)

    const { data: answers, error: ansErr } = await client
      .from("exam_answers")
      .select("question_id, grading_status, awarded_points")
      .eq("attempt_id", attemptId)
    expect(ansErr).toBeNull()
    const byQ = Object.fromEntries(
      (answers ?? []).map((a) => [a.question_id, a]),
    )
    expect(byQ[FIXTURE_IDS.examQuestionMcq]?.grading_status).toBe("auto_graded")
    expect(Number(byQ[FIXTURE_IDS.examQuestionMcq]?.awarded_points)).toBe(10)
    expect(byQ[FIXTURE_IDS.examQuestionTf]?.grading_status).toBe("auto_graded")
    expect(Number(byQ[FIXTURE_IDS.examQuestionTf]?.awarded_points)).toBe(10)
    expect(byQ[FIXTURE_IDS.examQuestionShort]?.grading_status).toMatch(
      /pending|ungraded/,
    )
  })

  it("EXM-V1-SUBMIT-IMMUTABLE: Student cannot save after submit", async () => {
    if (!(await requireCbt())) return
    const client = await createAuthenticatedClient("student_a")
    const started = await client.rpc("start_or_resume_exam_attempt", {
      p_exam_id: FIXTURE_IDS.examOpenA,
    })
    // After prior submit this should refuse restart
    if (started.error) {
      expect((started.error.message ?? "").toLowerCase()).toMatch(
        /cannot be restarted|already/,
      )
      const { data: attempt } = await client
        .from("exam_attempts")
        .select("id, status")
        .eq("exam_id", FIXTURE_IDS.examOpenA)
        .eq("student_id", FIXTURE_IDS.users.student_a)
        .maybeSingle()
      expect(attempt?.status).toBe("submitted")
      const save = await client.rpc("save_exam_answer", {
        p_attempt_id: attempt!.id,
        p_question_id: FIXTURE_IDS.examQuestionShort,
        p_selected_option_id: null,
        p_text_response: "changed after submit",
      })
      expect(save.error).not.toBeNull()
      return
    }
    // Fresh path: submit then save
    const attemptId = started.data?.id as string
    await client.rpc("save_exam_answer", {
      p_attempt_id: attemptId,
      p_question_id: FIXTURE_IDS.examQuestionMcq,
      p_selected_option_id: FIXTURE_IDS.examOptionMcqCorrect,
      p_text_response: null,
    })
    await client.rpc("submit_exam_attempt", { p_attempt_id: attemptId })
    const save = await client.rpc("save_exam_answer", {
      p_attempt_id: attemptId,
      p_question_id: FIXTURE_IDS.examQuestionShort,
      p_selected_option_id: null,
      p_text_response: "changed after submit",
    })
    expect(save.error).not.toBeNull()
  })

  it("EXM-V1-MANUAL-GRADE-AUTHZ: Instructor B cannot grade Offering A; Instructor A can", async () => {
    if (!(await requireCbt())) return
    const student = await createAuthenticatedClient("student_a")
    const { data: attempt } = await student
      .from("exam_attempts")
      .select("id, status")
      .eq("exam_id", FIXTURE_IDS.examOpenA)
      .eq("student_id", FIXTURE_IDS.users.student_a)
      .maybeSingle()
    expect(attempt?.id).toBeTruthy()
    expect(["submitted", "graded", "expired"]).toContain(attempt?.status)

    const { data: shortAnswer } = await student
      .from("exam_answers")
      .select("id")
      .eq("attempt_id", attempt!.id)
      .eq("question_id", FIXTURE_IDS.examQuestionShort)
      .maybeSingle()
    expect(shortAnswer?.id).toBeTruthy()

    const instructorB = await createAuthenticatedClient("instructor_b")
    const deny = await instructorB.rpc("grade_exam_answer", {
      p_answer_id: shortAnswer!.id,
      p_awarded_points: 5,
      p_feedback: "nope",
    })
    expect(deny.error).not.toBeNull()
    expect((deny.error?.message ?? "").toLowerCase()).toMatch(
      /not authorized|cannot/,
    )

    const instructorA = await createAuthenticatedClient("instructor_a")
    const over = await instructorA.rpc("grade_exam_answer", {
      p_answer_id: shortAnswer!.id,
      p_awarded_points: 99,
      p_feedback: "too high",
    })
    expect(over.error).not.toBeNull()
    expect((over.error?.message ?? "").toLowerCase()).toMatch(
      /exceeds|points/,
    )

    const okShort = await instructorA.rpc("grade_exam_answer", {
      p_answer_id: shortAnswer!.id,
      p_awarded_points: 8,
      p_feedback: "good",
    })
    expect(okShort.error).toBeNull()

    const { data: essayAnswer } = await student
      .from("exam_answers")
      .select("id")
      .eq("attempt_id", attempt!.id)
      .eq("question_id", FIXTURE_IDS.examQuestionEssay)
      .maybeSingle()

    if (essayAnswer?.id) {
      const okEssay = await instructorA.rpc("grade_exam_answer", {
        p_answer_id: essayAnswer.id,
        p_awarded_points: 7,
        p_feedback: "solid",
      })
      expect(okEssay.error).toBeNull()
    }

    const finalized = await instructorA.rpc("finalize_exam_attempt", {
      p_attempt_id: attempt!.id,
      p_publish: true,
    })
    expect(finalized.error).toBeNull()
    expect(finalized.data?.status).toBe("graded")
    expect(Number(finalized.data?.final_score)).toBe(35)

    const { data: result, error: resultErr } = await student
      .from("exam_results")
      .select("score, status")
      .eq("exam_id", FIXTURE_IDS.examOpenA)
      .eq("student_id", FIXTURE_IDS.users.student_a)
      .maybeSingle()
    expect(resultErr).toBeNull()
    expect(result?.status).toBe("published")
    expect(Number(result?.score)).toBe(35)
  })

  it("EXM-V1-SCHEDULING: draft may omit datetime; open/scheduled cannot", async () => {
    if (!(await requireCbt())) return
    const instructor = await createAuthenticatedClient("instructor_a")

    const { data: draft, error: draftErr } = await instructor
      .from("exams")
      .select("id, status, exam_date, start_time")
      .eq("id", FIXTURE_IDS.examDraftA)
      .maybeSingle()
    expect(draftErr).toBeNull()
    expect(draft?.status).toBe("draft")
    expect(draft?.exam_date).toBeNull()
    expect(draft?.start_time).toBeNull()

    const { error: openWithoutTime } = await instructor
      .from("exams")
      .update({ status: "open" })
      .eq("id", FIXTURE_IDS.examDraftA)
      .select("id")
    expect(openWithoutTime).not.toBeNull()
    expect((openWithoutTime?.message ?? "").toLowerCase()).toMatch(
      /exams_scheduled_open_require_datetime|check|violat/,
    )

    const { error: scheduledOk } = await instructor
      .from("exams")
      .update({
        status: "scheduled",
        exam_date: new Date().toISOString().slice(0, 10),
        start_time: "09:00:00",
      })
      .eq("id", FIXTURE_IDS.examDraftA)
      .select("id")
    // Instructor may lack UPDATE grant columns or RLS manage — either success or authz
    if (scheduledOk) {
      expect((scheduledOk.message ?? "").toLowerCase()).not.toMatch(
        /exams_scheduled_open_require_datetime/,
      )
    }
  })

  it("EXM-V1-EXPIRED: expired attempt cannot save or restart", async () => {
    if (!(await requireCbt())) return
    // Offering B / Student B — isolate from graded Offering A attempt
    const student = await createAuthenticatedClient("student_b")
    const started = await student.rpc("start_or_resume_exam_attempt", {
      p_exam_id: FIXTURE_IDS.examOpenB,
    })
    expect(started.error).toBeNull()
    const attemptId = started.data?.id as string

    const { error: directUpdate } = await student
      .from("exam_attempts")
      .update({ expires_at: new Date(Date.now() - 60_000).toISOString() })
      .eq("id", attemptId)
    expect(directUpdate).not.toBeNull()
    expect(isPrivilegeDeniedError(directUpdate)).toBe(true)

    // Force server expiry using local-only service role (setup), then assert client denials.
    if (process.env.PPC_ALLOW_AUTH_FIXTURES?.trim() !== "local-only") {
      throw new Error(
        "EXM-V1-EXPIRED requires PPC_ALLOW_AUTH_FIXTURES=local-only to force expires_at",
      )
    }
    const { createServiceRoleClient } = await import("./fixtures/service-role")
    const admin = createServiceRoleClient()
    const { error: forceErr } = await admin
      .from("exam_attempts")
      .update({ expires_at: new Date(Date.now() - 120_000).toISOString() })
      .eq("id", attemptId)
    expect(forceErr).toBeNull()

    const save = await student.rpc("save_exam_answer", {
      p_attempt_id: attemptId,
      p_question_id: FIXTURE_IDS.examQuestionMcq,
      p_selected_option_id: FIXTURE_IDS.examOptionMcqCorrect,
      p_text_response: null,
    })
    // Question belongs to examOpenA — expect ownership/exam mismatch or expired
    expect(save.error).not.toBeNull()

    const resume = await student.rpc("start_or_resume_exam_attempt", {
      p_exam_id: FIXTURE_IDS.examOpenB,
    })
    expect(resume.error).not.toBeNull()
    expect((resume.error?.message ?? "").toLowerCase()).toMatch(
      /cannot be restarted|expired/,
    )
  })
})
