import { describe, expect, it } from "vitest"

import type { PortalSession } from "@/lib/auth/access"
import {
  runCreateLesson,
  runCreateMaterial,
  runCreateModule,
  runUpdateLesson,
} from "@/lib/learning/content-mutations"
import {
  deriveLessonTypeFromMaterialTypes,
  normalizeMaterialSources,
  parseDbLessonType,
  parseDbMaterialType,
  summarizeLearningContent,
  validateMaterialSources,
} from "@/lib/learning/content-shared"
import type { LearningModule } from "@/types"

function session(
  roles: PortalSession["roles"],
  userId = "user-1",
): PortalSession {
  return {
    userId,
    email: "user@example.com",
    roles,
    displayName: "User",
    initials: "U",
    mustChangePassword: false,
  }
}

function form(entries: Record<string, string>): FormData {
  const data = new FormData()
  for (const [key, value] of Object.entries(entries)) data.set(key, value)
  return data
}

describe("learning content shared helpers", () => {
  it("parses lesson and material types from UI labels", () => {
    expect(parseDbLessonType("Video")).toBe("video")
    expect(parseDbLessonType("written lesson")).toBe("written")
    expect(parseDbLessonType("quiz")).toBeNull()
    expect(parseDbMaterialType("external_link")).toBe("external_link")
    expect(parseDbMaterialType("External link")).toBe("external_link")
  })

  it("validates material sources against type rules", () => {
    expect(
      validateMaterialSources({
        materialType: "text",
        fileUrl: null,
        externalUrl: null,
        content: null,
      }),
    ).toMatch(/Reading/i)
    expect(
      validateMaterialSources({
        materialType: "text",
        fileUrl: null,
        externalUrl: null,
        content: "Hello",
      }),
    ).toBeNull()
    expect(
      validateMaterialSources({
        materialType: "pdf",
        fileUrl: null,
        externalUrl: "https://example.com",
        content: null,
      }),
    ).toMatch(/Upload a file or paste a link/)
    expect(
      validateMaterialSources({
        materialType: "external_link",
        fileUrl: null,
        externalUrl: "javascript:alert(1)",
        content: null,
      }),
    ).toMatch(/valid http/i)
  })

  it("normalizes irrelevant source fields by content type", () => {
    expect(
      normalizeMaterialSources({
        materialType: "text",
        fileUrl: "https://example.com/a.pdf",
        externalUrl: "https://example.com",
        content: "Hello",
      }),
    ).toEqual({
      fileUrl: null,
      externalUrl: null,
      content: "Hello",
    })
    expect(
      normalizeMaterialSources({
        materialType: "pdf",
        fileUrl: "https://example.com/a.pdf",
        externalUrl: "https://example.com",
        content: "ignore",
      }),
    ).toEqual({
      fileUrl: "https://example.com/a.pdf",
      externalUrl: null,
      content: null,
    })
  })

  it("derives catalog lesson labels from content types without inventing materials", () => {
    expect(deriveLessonTypeFromMaterialTypes([])).toBe("mixed")
    expect(deriveLessonTypeFromMaterialTypes(["video"])).toBe("video")
    expect(deriveLessonTypeFromMaterialTypes(["text"])).toBe("written")
    expect(deriveLessonTypeFromMaterialTypes(["pdf"])).toBe("pdf")
    expect(deriveLessonTypeFromMaterialTypes(["video", "text"])).toBe("mixed")
  })

  it("summarizes modules without inventing progress", () => {
    const modules: LearningModule[] = [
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
            title: "L1",
            lessonType: "video",
            description: null,
            sortOrder: 1,
            isPublished: true,
            updatedAt: "",
            materials: [
              {
                id: "mat1",
                lessonId: "l1",
                title: "Clip",
                materialType: "video",
                fileUrl: null,
                externalUrl: "https://example.com",
                content: null,
                sortOrder: 1,
                isRequired: false,
                updatedAt: "",
              },
            ],
          },
          {
            id: "l2",
            moduleId: "m1",
            title: "L2",
            lessonType: "written",
            description: null,
            sortOrder: 2,
            isPublished: false,
            updatedAt: "",
            materials: [],
          },
        ],
      },
    ]
    expect(summarizeLearningContent(modules)).toEqual({
      moduleCount: 1,
      lessonCount: 2,
      publishedCount: 1,
      draftCount: 1,
      materialCount: 1,
    })
  })
})

describe("learning content mutations authorization", () => {
  it("rejects anonymous callers", async () => {
    const result = await runCreateModule(form({ courseId: "c1", title: "M1" }), {
      loadSession: async () => null,
    })
    expect(result.ok).toBe(false)
    if (!result.ok) expect(result.code).toBe("forbidden")
  })

  it("rejects students", async () => {
    const result = await runCreateModule(form({ courseId: "c1", title: "M1" }), {
      loadSession: async () => session(["student"]),
    })
    expect(result.ok).toBe(false)
    if (!result.ok) expect(result.code).toBe("forbidden")
  })

  it("validates module title before writing", async () => {
    const result = await runCreateModule(form({ courseId: "c1", title: " " }), {
      loadSession: async () => session(["admin"]),
      createSessionClient: async () => {
        throw new Error("should not reach client")
      },
    })
    expect(result.ok).toBe(false)
    if (!result.ok) expect(result.code).toBe("validation")
  })

  it("validates lesson type against DB enum", async () => {
    const result = await runCreateLesson(
      form({ moduleId: "m1", title: "Lesson", lessonType: "quiz" }),
      {
        loadSession: async () => session(["instructor"]),
        createSessionClient: async () => {
          throw new Error("should not reach client")
        },
      },
    )
    expect(result.ok).toBe(false)
    if (!result.ok) {
      expect(result.code).toBe("validation")
      expect(result.message).toMatch(/video, pdf, written, or mixed/)
    }
  })

  it("validates material sources before insert", async () => {
    const result = await runCreateMaterial(
      form({
        lessonId: "l1",
        title: "Reading",
        materialType: "pdf",
        externalUrl: "https://example.com",
      }),
      {
        loadSession: async () => session(["admin"]),
        createSessionClient: async () => {
          throw new Error("should not reach client")
        },
      },
    )
    expect(result.ok).toBe(false)
    if (!result.ok) expect(result.message).toMatch(/Upload a file or paste a link/)
  })

  it("allows instructor through auth gate (RLS still applies at DB)", async () => {
    let inserted: Record<string, unknown> | null = null
    const result = await runCreateModule(
      form({ courseId: "course-1", title: "Networks", sortOrder: "1" }),
      {
        loadSession: async () => session(["instructor"]),
        createSessionClient: async () =>
          ({
            from() {
              return {
                select() {
                  return {
                    eq() {
                      return {
                        order() {
                          return {
                            limit: async () => ({ data: [], error: null }),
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
                          data: { id: "mod-1" },
                          error: null,
                        }),
                      }
                    },
                  }
                },
              }
            },
          }) as never,
      },
    )
    expect(result.ok).toBe(true)
    expect(inserted).toMatchObject({
      course_id: "course-1",
      title: "Networks",
      sort_order: 1,
    })
  })

  it("updates lesson publish flag fields", async () => {
    let updated: Record<string, unknown> | null = null
    const result = await runUpdateLesson(
      form({
        lessonId: "l1",
        title: "Updated",
        lessonType: "video",
        sortOrder: "2",
        isPublished: "published",
      }),
      {
        loadSession: async () => session(["admin"]),
        createSessionClient: async () =>
          ({
            from() {
              return {
                update(payload: Record<string, unknown>) {
                  updated = payload
                  return {
                    eq() {
                      return {
                        select: async () => ({
                          data: [{ id: "l1" }],
                          error: null,
                        }),
                      }
                    },
                  }
                },
              }
            },
          }) as never,
      },
    )
    expect(result.ok).toBe(true)
    expect(updated).toMatchObject({
      title: "Updated",
      lesson_type: "video",
      sort_order: 2,
      is_published: true,
    })
  })
})
