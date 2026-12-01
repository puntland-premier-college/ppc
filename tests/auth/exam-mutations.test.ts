import { readFileSync } from "node:fs"
import { join } from "node:path"
import { describe, expect, it } from "vitest"

import type { PortalSession } from "@/lib/auth/access"
import {
  runCreateExam,
  runUpdateExam,
  runUpsertExamResult,
} from "@/lib/admin/exam-mutations"
import {
  mapExamStatus,
  mapResultStatus,
  toDbExamStatus,
  toDbExamType,
  toDbResultStatus,
} from "@/lib/admin/exam-shared"

const ROOT = join(__dirname, "../..")

function session(
  roles: PortalSession["roles"],
  userId = "admin-user-id",
): PortalSession {
  return {
    userId,
    email: "admin@example.com",
    roles,
    displayName: "Admin",
    initials: "A",
    mustChangePassword: false,
  }
}

type MockState = {
  offering?: { id: string } | null
  exam?: { id: string; course_offering_id: string; max_score?: number; status?: string } | null
  lookupError?: { code?: string; message?: string } | null
  writeError?: { code?: string; message?: string } | null
  updateCount?: number
  inserts: Record<string, unknown>[]
  updates: { table: string; payload: Record<string, unknown> }[]
}

function createMockSessionClient(state: MockState) {
  return {
    from(table: string) {
      if (table === "course_offerings") {
        return {
          select() {
            return {
              eq() {
                return {
                  maybeSingle: async () => ({
                    data: state.offering ?? null,
                    error: null,
                  }),
                }
              },
            }
          },
        }
      }
      if (table === "exams") {
        return {
          select() {
            return {
              eq() {
                return {
                  maybeSingle: async () => ({
                    data: state.exam ?? null,
                    error: state.lookupError ?? null,
                  }),
                }
              },
            }
          },
          insert(payload: Record<string, unknown>) {
            state.inserts.push(payload)
            return {
              select() {
                return {
                  maybeSingle: async () => {
                    if (state.writeError) {
                      return { data: null, error: state.writeError }
                    }
                    return { data: { id: "exam-uuid-1" }, error: null }
                  },
                }
              },
            }
          },
          update(payload: Record<string, unknown>, _opts?: { count?: string }) {
            return {
              eq: async () => {
                state.updates.push({ table: "exams", payload })
                if (state.writeError) {
                  return { data: null, error: state.writeError, count: 0 }
                }
                return {
                  data: null,
                  error: null,
                  count: state.updateCount ?? 1,
                }
              },
            }
          },
        }
      }
      if (table === "exam_results") {
        return {
          insert(payload: Record<string, unknown>) {
            state.inserts.push(payload)
            return {
              select() {
                return {
                  maybeSingle: async () => {
                    if (state.writeError) {
                      return { data: null, error: state.writeError }
                    }
                    return { data: { id: "result-uuid-1" }, error: null }
                  },
                }
              },
            }
          },
          update(payload: Record<string, unknown>, _opts?: { count?: string }) {
            return {
              eq() {
                return {
                  eq: async () => {
                    state.updates.push({ table: "exam_results", payload })
                    if (state.writeError) {
                      return { data: null, error: state.writeError, count: 0 }
                    }
                    return {
                      data: null,
                      error: null,
                      count: state.updateCount ?? 1,
                    }
                  },
                }
              },
            }
          },
        }
      }
      throw new Error(`Unexpected table ${table}`)
    },
  }
}

function examForm(overrides: Record<string, string> = {}): FormData {
  const fd = new FormData()
  const values = {
    courseOfferingId: "offering-1",
    title: "Midterm Examination",
    examType: "Midterm",
    examDate: "2026-10-20",
    startTime: "09:00",
    durationMinutes: "120",
    maxScore: "100",
    instructions: "Bring student ID",
    status: "Scheduled",
    ...overrides,
  }
  for (const [key, value] of Object.entries(values)) {
    fd.set(key, value)
  }
  return fd
}

describe("exam status mapping", () => {
  it("maps DB statuses to UI labels", () => {
    expect(mapExamStatus("scheduled")).toBe("Scheduled")
    expect(mapExamStatus("open")).toBe("Open")
    expect(toDbExamStatus("Upcoming")).toBe("scheduled")
    expect(toDbExamType("Final Exam")).toBe("final")
    expect(mapResultStatus("published")).toBe("Published")
    expect(toDbResultStatus("Pending")).toBe("draft")
  })
})

describe("exam mutations", () => {
  it("rejects non-admin callers", async () => {
    const result = await runCreateExam(examForm(), {
      loadSession: async () => session(["student"]),
    })
    expect(result.ok).toBe(false)
    if (!result.ok) expect(result.code).toBe("forbidden")
  })

  it("requires a course offering", async () => {
    const result = await runCreateExam(examForm({ courseOfferingId: "" }), {
      loadSession: async () => session(["admin"]),
      createSessionClient: async () =>
        createMockSessionClient({ offering: null, inserts: [], updates: [] }) as never,
    })
    expect(result.ok).toBe(false)
    if (!result.ok) expect(result.code).toBe("validation")
  })

  it("creates an exam with mapped DB enums", async () => {
    const state: MockState = {
      offering: { id: "offering-1" },
      inserts: [],
      updates: [],
    }
    const result = await runCreateExam(examForm({ status: "Draft" }), {
      loadSession: async () => session(["admin"]),
      createSessionClient: async () => createMockSessionClient(state) as never,
    })
    expect(result.ok).toBe(true)
    expect(state.inserts[0]).toMatchObject({
      course_offering_id: "offering-1",
      title: "Midterm Examination",
      exam_type: "midterm",
      status: "draft",
      max_score: 100,
      duration_minutes: 120,
    })
  })

  it("updates exam without changing course offering", async () => {
    const state: MockState = {
      exam: { id: "exam-1", course_offering_id: "offering-1" },
      offering: { id: "offering-1" },
      inserts: [],
      updates: [],
    }
    const result = await runUpdateExam(
      examForm({ id: "exam-1", title: "Updated Midterm", status: "Open" }),
      {
        loadSession: async () => session(["admin"]),
        createSessionClient: async () => createMockSessionClient(state) as never,
      },
    )
    expect(result.ok).toBe(true)
    expect(state.updates[0].payload).toMatchObject({
      title: "Updated Midterm",
      status: "open",
    })
    expect(state.updates[0].payload).not.toHaveProperty("course_offering_id")
  })

  it("rejects scores above max_score", async () => {
    const state: MockState = {
      exam: { id: "exam-1", course_offering_id: "offering-1", max_score: 100 },
      inserts: [],
      updates: [],
    }
    const fd = new FormData()
    fd.set("examId", "exam-1")
    fd.set("studentUserId", "student-1")
    fd.set("score", "105")
    fd.set("status", "Draft")
    const result = await runUpsertExamResult(fd, {
      loadSession: async () => session(["admin"]),
      createSessionClient: async () => createMockSessionClient(state) as never,
    })
    expect(result.ok).toBe(false)
    if (!result.ok) {
      expect(result.code).toBe("validation")
      expect(result.message).toMatch(/maximum/i)
    }
  })

  it("creates a draft result for an eligible student path", async () => {
    const state: MockState = {
      exam: { id: "exam-1", course_offering_id: "offering-1", max_score: 100 },
      inserts: [],
      updates: [],
    }
    const fd = new FormData()
    fd.set("examId", "exam-1")
    fd.set("studentUserId", "student-1")
    fd.set("score", "82")
    fd.set("grade", "A")
    fd.set("status", "Draft")
    const result = await runUpsertExamResult(fd, {
      loadSession: async () => session(["admin"]),
      createSessionClient: async () => createMockSessionClient(state) as never,
    })
    expect(result.ok).toBe(true)
    expect(state.inserts[0]).toMatchObject({
      exam_id: "exam-1",
      student_id: "student-1",
      score: 82,
      status: "draft",
      published_at: null,
    })
  })

  it("maps privilege errors clearly", async () => {
    const state: MockState = {
      offering: { id: "offering-1" },
      inserts: [],
      updates: [],
      writeError: {
        code: "42501",
        message: "permission denied for table exams",
      },
    }
    const result = await runCreateExam(examForm(), {
      loadSession: async () => session(["admin"]),
      createSessionClient: async () => createMockSessionClient(state) as never,
    })
    expect(result.ok).toBe(false)
    if (!result.ok) {
      expect(result.code).toBe("privilege")
      expect(result.message).toMatch(/write grants/i)
    }
  })

  it("list page is database-driven", () => {
    const list = readFileSync(
      join(ROOT, "components/admin/exams/exams-results.tsx"),
      "utf8",
    )
    const page = readFileSync(join(ROOT, "app/admin/exams/page.tsx"), "utf8")
    expect(list).not.toMatch(/from '@\/data\/assessments'/)
    expect(page).toMatch(/listAdminExams/)
    expect(page).toMatch(/AdminManagedListSkeleton kind="exams"/)
  })

  it("form selects course offerings from options", () => {
    const form = readFileSync(
      join(ROOT, "components/admin/exams/exam-form-modal.tsx"),
      "utf8",
    )
    expect(form).toMatch(/Course Offering/)
    expect(form).toMatch(/courseOfferingId/)
    expect(form).toMatch(/options\.offerings/)
  })
})
