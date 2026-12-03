import { readFileSync } from "node:fs"
import { join } from "node:path"

import { describe, expect, it } from "vitest"

import { mapSubmissionStatusLabel, studentAssignmentBucket } from "@/lib/assignments/format"
import { buildFeedbackFilePath, parseAssignmentStoragePath } from "@/lib/assignments/storage-paths"
import { runReturnSubmission, runSetAssignmentStatus } from "@/lib/assignments/mutations"
import type { PortalSession } from "@/lib/auth/access"

const SUB = "11111111-1111-4111-8111-111111111111"
const OBJ = "22222222-2222-4222-8222-222222222222"

describe("assignment exchange helpers", () => {
  it("builds and parses instructor feedback file paths", () => {
    const path = buildFeedbackFilePath({ submissionId: SUB, originalFilename: "../marked work.pdf", objectId: OBJ })
    expect(path).toBe(`assignments/feedback/${SUB}/${OBJ}-marked_work.pdf`)
    expect(parseAssignmentStoragePath(path)).toEqual({ kind: "feedback", submissionId: SUB, objectFilename: `${OBJ}-marked_work.pdf` })
    expect(parseAssignmentStoragePath(`assignments/feedback/not-a-uuid/x.pdf`)).toBeNull()
  })

  it("puts returned work in its own bucket with a clear label", () => {
    expect(studentAssignmentBucket({ dueDate: null, latestStatus: "returned" })).toBe("returned")
    expect(studentAssignmentBucket({ dueDate: null, latestStatus: "graded" })).toBe("graded")
    expect(mapSubmissionStatusLabel("returned")).toBe("Returned for changes")
  })
})

describe("assignment exchange actions", () => {
  const student: PortalSession = {
    userId: "s",
    email: "s@ppc.test",
    roles: ["student"],
    displayName: "S",
    initials: "S",
    mustChangePassword: false,
  }
  const noClient = async () => {
    throw new Error("must not be called")
  }

  it("only instructors can send work back or change assignment status", async () => {
    const fd = new FormData()
    fd.set("submissionId", SUB)
    fd.set("feedback", "Fix question 2")
    const r1 = await runReturnSubmission(fd, { loadSession: async () => student, createSessionClient: noClient })
    expect(r1.ok).toBe(false)
    const fd2 = new FormData()
    fd2.set("assignmentId", SUB)
    fd2.set("status", "published")
    const r2 = await runSetAssignmentStatus(fd2, { loadSession: async () => student, createSessionClient: noClient })
    expect(r2.ok).toBe(false)
  })

  it("requires feedback when sending work back", async () => {
    const instructor: PortalSession = { ...student, roles: ["instructor"] }
    const fd = new FormData()
    fd.set("submissionId", SUB)
    const r = await runReturnSubmission(fd, { loadSession: async () => instructor, createSessionClient: noClient })
    expect(r).toMatchObject({ ok: false, code: "validation" })
  })

  it("migration keeps feedback files private and lets returned work be resubmitted", () => {
    const sql = readFileSync(join(process.cwd(), "supabase/migrations/20261203140000_assignment_feedback_and_return.sql"), "utf8")
    expect(sql).toMatch(/enable row level security/)
    expect(sql).toMatch(/feedback_files_select_student[\s\S]*s\.student_id = auth\.uid\(\)/)
    expect(sql).toMatch(/and not v_returned/)
    expect(sql).not.toMatch(/to anon/)
  })
})
