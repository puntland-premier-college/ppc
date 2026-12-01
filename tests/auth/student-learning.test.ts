import { describe, expect, it } from "vitest"

import type { PortalSession } from "@/lib/auth/access"
import {
  buildLessonNav,
  computeProgressPercent,
  filterPublishedModules,
  selectContinueLesson,
} from "@/lib/student/learning"
import {
  runMarkLessonComplete,
  runRecordLessonAccess,
} from "@/lib/student/progress-mutations"
import type { LearningModule, StudentLessonNavItem, StudentLessonProgress } from "@/types"

function session(
  roles: PortalSession["roles"],
  userId = "student-1",
): PortalSession {
  return {
    userId,
    email: "student@example.com",
    roles,
    displayName: "Student",
    initials: "S",
    mustChangePassword: false,
  }
}

function form(entries: Record<string, string>): FormData {
  const data = new FormData()
  for (const [key, value] of Object.entries(entries)) data.set(key, value)
  return data
}

const sampleModules: LearningModule[] = [
  {
    id: "m1",
    courseId: "c1",
    title: "Intro",
    description: null,
    sortOrder: 1,
    updatedAt: "",
    lessons: [
      {
        id: "l1",
        moduleId: "m1",
        title: "Published A",
        lessonType: "video",
        description: null,
        sortOrder: 1,
        isPublished: true,
        updatedAt: "",
        materials: [],
      },
      {
        id: "l-draft",
        moduleId: "m1",
        title: "Draft hidden",
        lessonType: "written",
        description: null,
        sortOrder: 2,
        isPublished: false,
        updatedAt: "",
        materials: [],
      },
    ],
  },
  {
    id: "m2",
    courseId: "c1",
    title: "Next",
    description: null,
    sortOrder: 2,
    updatedAt: "",
    lessons: [
      {
        id: "l2",
        moduleId: "m2",
        title: "Published B",
        lessonType: "pdf",
        description: null,
        sortOrder: 1,
        isPublished: true,
        updatedAt: "",
        materials: [],
      },
    ],
  },
]

describe("student learning content helpers", () => {
  it("filters unpublished lessons from student outlines", () => {
    const filtered = filterPublishedModules(sampleModules)
    expect(filtered).toHaveLength(2)
    expect(filtered[0]?.lessons.map((l) => l.id)).toEqual(["l1"])
    expect(filtered.flatMap((m) => m.lessons).some((l) => !l.isPublished)).toBe(
      false,
    )
  })

  it("builds ordered lesson navigation for published content only", () => {
    const nav = buildLessonNav("COMP4119", sampleModules)
    expect(nav.map((item) => item.id)).toEqual(["l1", "l2"])
    expect(nav[0]?.href).toBe("/student/courses/COMP4119/lessons/l1")
  })

  it("does not invent progress percentages without published lessons", () => {
    expect(computeProgressPercent(0, 0)).toBeNull()
    expect(computeProgressPercent(2, 1)).toBe(50)
  })

  it("selects continue lesson from last accessed incomplete, else first incomplete", () => {
    const nav = buildLessonNav("COMP4119", sampleModules) as StudentLessonNavItem[]
    const progress = new Map<string, StudentLessonProgress>([
      [
        "l1",
        {
          lessonId: "l1",
          status: "completed",
          progressPercent: 100,
          lastAccessedAt: "2026-01-01T00:00:00.000Z",
          completedAt: "2026-01-01T00:00:00.000Z",
        },
      ],
      [
        "l2",
        {
          lessonId: "l2",
          status: "in_progress",
          progressPercent: 0,
          lastAccessedAt: "2026-01-02T00:00:00.000Z",
          completedAt: null,
        },
      ],
    ])
    expect(selectContinueLesson(nav, progress)?.id).toBe("l2")

    const noneCompleted = new Map<string, StudentLessonProgress>()
    expect(selectContinueLesson(nav, noneCompleted)?.id).toBe("l1")
  })
})

describe("student progress mutations authorization", () => {
  it("rejects non-students", async () => {
    const result = await runMarkLessonComplete(form({ lessonId: "l1" }), {
      loadSession: async () => session(["instructor"]),
    })
    expect(result.ok).toBe(false)
    if (!result.ok) expect(result.code).toBe("forbidden")
  })

  it("rejects anonymous callers", async () => {
    const result = await runRecordLessonAccess(form({ lessonId: "l1" }), {
      loadSession: async () => null,
    })
    expect(result.ok).toBe(false)
    if (!result.ok) expect(result.code).toBe("forbidden")
  })

  it("validates lesson id", async () => {
    const result = await runMarkLessonComplete(form({ lessonId: " " }), {
      loadSession: async () => session(["student"]),
      createSessionClient: async () => {
        throw new Error("should not reach client")
      },
    })
    expect(result.ok).toBe(false)
    if (!result.ok) expect(result.code).toBe("validation")
  })

  it("marks complete via upsert path for enrolled student", async () => {
    let inserted: Record<string, unknown> | null = null
    const result = await runMarkLessonComplete(form({ lessonId: "l1" }), {
      loadSession: async () => session(["student"], "student-1"),
      createSessionClient: async () =>
        ({
          from() {
            return {
              select() {
                return {
                  eq() {
                    return {
                      eq() {
                        return {
                          maybeSingle: async () => ({ data: null, error: null }),
                        }
                      },
                    }
                  },
                }
              },
              insert(payload: Record<string, unknown>) {
                inserted = payload
                return {
                  select() {
                    return {
                      maybeSingle: async () => ({
                        data: { id: "prog-1" },
                        error: null,
                      }),
                    }
                  },
                }
              },
            }
          },
        }) as never,
    })
    expect(result.ok).toBe(true)
    expect(inserted).toMatchObject({
      student_id: "student-1",
      lesson_id: "l1",
      status: "completed",
      progress_percent: 100,
    })
  })
})
