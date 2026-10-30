/**
 * Assignment V1 Stage 1 — authenticated RLS + RPC runtime checks.
 * Uses anon key + fixture user JWT — never service-role for allow/deny.
 * Requires local Supabase (security harness rejects cloud URLs), applied
 * production-aligned test GRANTs, and seeded Auth fixtures.
 *
 * Cloud JWT execution: NOT supported by this harness (see env.ts local URL guard).
 */

import { describe, expect, it } from "vitest"
import { FIXTURE_IDS } from "./fixtures/auth-fixture-spec"
import {
  createAuthenticatedClient,
  isPrivilegeDeniedError,
  isRlsFilteredSelect,
} from "./helpers/clients"
import { hasAuthenticatedFixtureEnv } from "./helpers/env"

const canRun = hasAuthenticatedFixtureEnv()

describe.runIf(canRun)("Assignment V1 Stage 1 authenticated RLS/RPC", () => {
  it("ASG-V1-STUDENT-PUBLISHED-SELECT / ASG-V1-STUDENT-OWN-READ: Student A can SELECT published enrolled assignment", async () => {
    const client = await createAuthenticatedClient("student_a")
    const { data, error } = await client
      .from("assignments")
      .select("id, status")
      .eq("id", FIXTURE_IDS.assignmentA)
    expect(isPrivilegeDeniedError(error)).toBe(false)
    expect(error).toBeNull()
    expect(data).toHaveLength(1)
    expect(data?.[0]?.status).toBe("published")
  })

  it("ASG-V1-STUDENT-DRAFT-DENY: Student A cannot SELECT draft assignment", async () => {
    const client = await createAuthenticatedClient("student_a")
    const { data, error } = await client
      .from("assignments")
      .select("id")
      .eq("id", FIXTURE_IDS.assignmentDraft)
    expect(isPrivilegeDeniedError(error)).toBe(false)
    expect(isRlsFilteredSelect(data, error)).toBe(true)
  })

  it("ASG-V1-STUDENT-OTHER-OFFERING-DENY: Student A cannot SELECT Offering B assignment", async () => {
    const client = await createAuthenticatedClient("student_a")
    const { data, error } = await client
      .from("assignments")
      .select("id")
      .eq("id", FIXTURE_IDS.assignmentB)
    expect(isPrivilegeDeniedError(error)).toBe(false)
    expect(isRlsFilteredSelect(data, error)).toBe(true)
  })

  it("ASG-V1-DIRECT-INSERT-DENY: Student cannot directly INSERT into submissions", async () => {
    const client = await createAuthenticatedClient("student_a")
    const { data, error } = await client.from("submissions").insert({
      assignment_id: FIXTURE_IDS.assignmentLateOpen,
      student_id: FIXTURE_IDS.users.student_a,
      attempt_number: 99,
      text_content: "direct insert bypass",
      status: "submitted",
      submitted_at: new Date().toISOString(),
    }).select("id")
    expect(data === null || data.length === 0).toBe(true)
    expect(error).not.toBeNull()
    expect(isPrivilegeDeniedError(error)).toBe(true)
  })

  it("ASG-V1-SPOOF-STUDENT-INSERT-DENY: Student A cannot INSERT as Student B", async () => {
    const client = await createAuthenticatedClient("student_a")
    const { data, error } = await client.from("submissions").insert({
      assignment_id: FIXTURE_IDS.assignmentLateOpen,
      student_id: FIXTURE_IDS.users.student_b,
      attempt_number: 1,
      text_content: "spoof identity",
      status: "submitted",
      submitted_at: new Date().toISOString(),
    }).select("id")
    expect(data === null || data.length === 0).toBe(true)
    expect(error).not.toBeNull()
    expect(isPrivilegeDeniedError(error)).toBe(true)
  })

  it("ASG-V1-SUBMIT-RPC-OK: Student can create a valid submission through the RPC", async () => {
    const client = await createAuthenticatedClient("student_a")
    const { data, error } = await client.rpc("create_assignment_submission", {
      p_assignment_id: FIXTURE_IDS.assignmentA,
      p_text_content: "valid rpc submit",
    })
    expect(error).toBeNull()
    expect(data?.student_id).toBe(FIXTURE_IDS.users.student_a)
    expect(data?.assignment_id).toBe(FIXTURE_IDS.assignmentA)
    expect(Number(data?.attempt_number)).toBeGreaterThanOrEqual(2)
    expect(["submitted", "late"]).toContain(data?.status)
  })

  it("ASG-V1-SUBMIT-DRAFT-DENY: Student cannot submit to draft assignment", async () => {
    const client = await createAuthenticatedClient("student_a")
    const { data, error } = await client.rpc("create_assignment_submission", {
      p_assignment_id: FIXTURE_IDS.assignmentDraft,
      p_text_content: "should fail",
    })
    expect(data).toBeNull()
    expect(error).not.toBeNull()
    expect((error?.message ?? "").toLowerCase()).toMatch(/not open|draft|status/)
  })

  it("ASG-V1-SUBMIT-BEFORE-AVAILABLE-DENY: Student cannot submit before available_from", async () => {
    const client = await createAuthenticatedClient("student_a")
    const { data, error } = await client.rpc("create_assignment_submission", {
      p_assignment_id: FIXTURE_IDS.assignmentFuture,
      p_text_content: "too early",
    })
    expect(data).toBeNull()
    expect(error).not.toBeNull()
    expect((error?.message ?? "").toLowerCase()).toMatch(/not available|available/)
  })

  it("ASG-V1-SUBMIT-LATE-DISABLED-DENY: Late submit blocked when disabled", async () => {
    const client = await createAuthenticatedClient("student_a")
    const { data, error } = await client.rpc("create_assignment_submission", {
      p_assignment_id: FIXTURE_IDS.assignmentLateClosed,
      p_text_content: "late blocked",
    })
    expect(data).toBeNull()
    expect(error).not.toBeNull()
    expect((error?.message ?? "").toLowerCase()).toMatch(/late|due date/)
  })

  it("ASG-V1-SUBMIT-LATE-ALLOWED: Late submit allowed when enabled", async () => {
    const client = await createAuthenticatedClient("student_a")
    const { data, error } = await client.rpc("create_assignment_submission", {
      p_assignment_id: FIXTURE_IDS.assignmentLateOpen,
      p_text_content: "late ok",
    })
    expect(error).toBeNull()
    expect(data?.status).toBe("late")
    expect(data?.attempt_number).toBe(1)
  })

  it("ASG-V1-ATTEMPT-SEQUENCE + ASG-V1-MAX-ATTEMPTS: sequential attempts and limit", async () => {
    const client = await createAuthenticatedClient("student_a")
    const first = await client.rpc("create_assignment_submission", {
      p_assignment_id: FIXTURE_IDS.assignmentMaxAttempts,
      p_text_content: "attempt 1",
    })
    expect(first.error).toBeNull()
    expect(first.data?.attempt_number).toBe(1)

    const second = await client.rpc("create_assignment_submission", {
      p_assignment_id: FIXTURE_IDS.assignmentMaxAttempts,
      p_text_content: "attempt 2",
    })
    expect(second.error).toBeNull()
    expect(second.data?.attempt_number).toBe(2)

    const third = await client.rpc("create_assignment_submission", {
      p_assignment_id: FIXTURE_IDS.assignmentMaxAttempts,
      p_text_content: "attempt 3",
    })
    expect(third.data).toBeNull()
    expect(third.error).not.toBeNull()
    expect((third.error?.message ?? "").toLowerCase()).toMatch(/maximum attempts/)

    const { data: rows, error } = await client
      .from("submissions")
      .select("attempt_number")
      .eq("assignment_id", FIXTURE_IDS.assignmentMaxAttempts)
      .order("attempt_number")
    expect(error).toBeNull()
    expect(rows?.map((r) => r.attempt_number)).toEqual([1, 2])
  })

  it("ASG-V1-CONCURRENT-MAX-ATTEMPTS: concurrent RPCs cannot exceed max_attempts", async () => {
    const client = await createAuthenticatedClient("student_a")
    const [a, b] = await Promise.all([
      client.rpc("create_assignment_submission", {
        p_assignment_id: FIXTURE_IDS.assignmentConcurrentLimit,
        p_text_content: "race a",
      }),
      client.rpc("create_assignment_submission", {
        p_assignment_id: FIXTURE_IDS.assignmentConcurrentLimit,
        p_text_content: "race b",
      }),
    ])
    const successes = [a, b].filter((r) => r.error == null && r.data != null)
    const failures = [a, b].filter((r) => r.error != null)
    expect(successes).toHaveLength(1)
    expect(failures).toHaveLength(1)
    expect((failures[0]?.error?.message ?? "").toLowerCase()).toMatch(
      /maximum attempts/,
    )

    const { data: rows, error } = await client
      .from("submissions")
      .select("id")
      .eq("assignment_id", FIXTURE_IDS.assignmentConcurrentLimit)
    expect(error).toBeNull()
    expect(rows).toHaveLength(1)
  })

  it("ASG-V1-CROSS-STUDENT-SUBMISSION-DENY: Student B cannot read Student A submission", async () => {
    const client = await createAuthenticatedClient("student_b")
    const { data, error } = await client
      .from("submissions")
      .select("id")
      .eq("id", FIXTURE_IDS.submissionA)
    expect(isPrivilegeDeniedError(error)).toBe(false)
    expect(isRlsFilteredSelect(data, error)).toBe(true)
  })

  it("ASG-V1-STUDENT-OWN-READ: Student A can SELECT own submission", async () => {
    const client = await createAuthenticatedClient("student_a")
    const { data, error } = await client
      .from("submissions")
      .select("id, student_id")
      .eq("id", FIXTURE_IDS.submissionA)
    expect(isPrivilegeDeniedError(error)).toBe(false)
    expect(error).toBeNull()
    expect(data).toHaveLength(1)
    expect(data?.[0]?.student_id).toBe(FIXTURE_IDS.users.student_a)
  })

  it("ASG-V1-STUDENT-GRADE-FIELD-DENY: Student cannot set score/feedback", async () => {
    const client = await createAuthenticatedClient("student_a")
    const { data, error } = await client
      .from("submissions")
      .update({ score: 99, feedback: "hacked" })
      .eq("id", FIXTURE_IDS.submissionA)
      .select("id")
    expect(data === null || data.length === 0).toBe(true)
    expect(error !== null || (data?.length ?? 0) === 0).toBe(true)
    // After corrective migration: column privilege deny preferred.
    if (error) {
      expect(isPrivilegeDeniedError(error)).toBe(true)
    }
  })

  it("ASG-V1-STUDENT-STATUS-TIMESTAMP-DENY: Student cannot UPDATE status or submitted_at", async () => {
    const client = await createAuthenticatedClient("student_a")
    const { data, error } = await client
      .from("submissions")
      .update({
        status: "graded",
        submitted_at: new Date("2099-01-01T00:00:00.000Z").toISOString(),
      })
      .eq("id", FIXTURE_IDS.submissionA)
      .select("id")
    expect(data === null || data.length === 0).toBe(true)
    expect(error).not.toBeNull()
    expect(isPrivilegeDeniedError(error)).toBe(true)
  })

  it("ASG-V1-GRADED-BY-SPOOF-DENY: Instructor cannot spoof graded_by via direct UPDATE", async () => {
    const client = await createAuthenticatedClient("instructor_a")
    const { data, error } = await client
      .from("submissions")
      .update({
        score: 50,
        feedback: "spoof",
        graded_by: FIXTURE_IDS.users.instructor_b,
        graded_at: new Date().toISOString(),
        status: "graded",
      })
      .eq("id", FIXTURE_IDS.submissionA)
      .select("id")
    expect(data === null || data.length === 0).toBe(true)
    expect(error).not.toBeNull()
    expect(isPrivilegeDeniedError(error)).toBe(true)
  })

  it("ASG-V1-INSTRUCTOR-B-GRADE-DENY: Instructor B cannot grade Offering A", async () => {
    const client = await createAuthenticatedClient("instructor_b")
    const { data, error } = await client.rpc("grade_assignment_submission", {
      p_submission_id: FIXTURE_IDS.submissionA,
      p_score: 10,
      p_feedback: "unauthorized",
    })
    expect(data).toBeNull()
    expect(error).not.toBeNull()
    expect((error?.message ?? "").toLowerCase()).toMatch(/not authorized|authorized/)
  })

  it("ASG-V1-GRADE-OLD-ATTEMPT-DENY: cannot grade older attempt when newer exists", async () => {
    const student = await createAuthenticatedClient("student_a")
    const a1 = await student.rpc("create_assignment_submission", {
      p_assignment_id: FIXTURE_IDS.assignmentA,
      p_text_content: "fresh attempt for grade deny",
    })
    expect(a1.error).toBeNull()
    const latestId = a1.data?.id as string
    expect(latestId).toBeTruthy()

    const instructor = await createAuthenticatedClient("instructor_a")
    const { data, error } = await instructor.rpc("grade_assignment_submission", {
      p_submission_id: FIXTURE_IDS.submissionA,
      p_score: 40,
      p_feedback: "old attempt",
    })
    expect(data).toBeNull()
    expect(error).not.toBeNull()
    expect((error?.message ?? "").toLowerCase()).toMatch(/latest attempt/)

    const graded = await instructor.rpc("grade_assignment_submission", {
      p_submission_id: latestId,
      p_score: 88,
      p_feedback: "latest ok",
    })
    expect(graded.error).toBeNull()
    expect(graded.data?.status).toBe("graded")
    expect(Number(graded.data?.score)).toBe(88)
    expect(graded.data?.graded_by).toBe(FIXTURE_IDS.users.instructor_a)
  })

  it("ASG-V1-SCORE-MAX: score above max_score is rejected", async () => {
    const student = await createAuthenticatedClient("student_a")
    const created = await student.rpc("create_assignment_submission", {
      p_assignment_id: FIXTURE_IDS.assignmentLateOpen,
      p_text_content: "for score max",
    })
    expect(created.error).toBeNull()
    const instructor = await createAuthenticatedClient("instructor_a")
    const { data, error } = await instructor.rpc("grade_assignment_submission", {
      p_submission_id: created.data?.id,
      p_score: 1000,
      p_feedback: "too high",
    })
    expect(data).toBeNull()
    expect(error).not.toBeNull()
    expect((error?.message ?? "").toLowerCase()).toMatch(/max_score|between 0/)
  })

  it("ASG-V1-SUBMISSION-FILE-CROSS-DENY: Student B cannot read Student A file metadata", async () => {
    const client = await createAuthenticatedClient("student_b")
    const { data, error } = await client
      .from("submission_files")
      .select("id")
      .eq("id", FIXTURE_IDS.submissionFileA)
    expect(isPrivilegeDeniedError(error)).toBe(false)
    expect(isRlsFilteredSelect(data, error)).toBe(true)
  })

  it("ASG-V1-INSTRUCTOR-SELECT-OFFERING: Instructor A can SELECT Offering A submissions", async () => {
    const client = await createAuthenticatedClient("instructor_a")
    const { data, error } = await client
      .from("submissions")
      .select("id")
      .eq("id", FIXTURE_IDS.submissionA)
    expect(isPrivilegeDeniedError(error)).toBe(false)
    expect(error).toBeNull()
    expect(data).toHaveLength(1)
  })
})

describe.runIf(!canRun)("Assignment V1 Stage 1 authenticated RLS skipped", () => {
  it("skips until local Supabase URL/anon key and fixture passwords are set (cloud JWT not supported here)", () => {
    expect(canRun).toBe(false)
  })
})
