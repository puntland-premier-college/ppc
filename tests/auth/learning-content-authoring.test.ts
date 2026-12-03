import { describe, expect, it } from "vitest"

import type { PortalSession } from "@/lib/auth/access"
import {
  runCreateLesson,
  runCreateMaterial,
  runSetLessonPublished,
  runUpdateLesson,
  runUpdateMaterial,
} from "@/lib/learning/content-mutations"

function session(roles: PortalSession["roles"]): PortalSession {
  return { userId: "u1", email: "u@x.test", roles, displayName: "U", initials: "U", mustChangePassword: false }
}
const admin = { loadSession: async () => session(["admin"]) }

function form(entries: Record<string, string>): FormData {
  const data = new FormData()
  for (const [key, value] of Object.entries(entries)) data.set(key, value)
  return data
}

type Call = { table: string; op: string; payload?: unknown }

/** Minimal chainable Supabase mock: records writes, answers reads from `rows`. */
function mockClient(opts: { rows?: Record<string, unknown[]>; count?: number } = {}) {
  const calls: Call[] = []
  const client = {
    from(table: string) {
      const chain = {
        _op: "select",
        _payload: undefined as unknown,
        select() {
          return chain
        },
        insert(payload: unknown) {
          chain._op = "insert"
          chain._payload = payload
          calls.push({ table, op: "insert", payload })
          return chain
        },
        update(payload: unknown) {
          chain._op = "update"
          chain._payload = payload
          calls.push({ table, op: "update", payload })
          return chain
        },
        eq() {
          return chain
        },
        order() {
          return chain
        },
        limit: async () => ({ data: [], error: null }),
        maybeSingle: async () => ({ data: { id: "new-id" }, error: null }),
        then(resolve: (v: unknown) => void) {
          if (chain._op === "select" && table === "lesson_materials" && opts.count !== undefined) {
            resolve({ data: null, error: null, count: opts.count })
            return
          }
          if (chain._op === "update") {
            resolve({ data: [{ id: "row-1", lesson_id: "lesson-1" }], error: null })
            return
          }
          resolve({ data: opts.rows?.[table] ?? [], error: null })
        },
      }
      return chain
    },
  }
  return { calls, client: async () => client as never }
}

describe("course content authoring rules", () => {
  it("creates a lesson without a hand-picked type (starts as mixed, draft)", async () => {
    const m = mockClient()
    const result = await runCreateLesson(form({ moduleId: "m1", title: "Data storage" }), {
      ...admin,
      createSessionClient: m.client,
    })
    expect(result.ok).toBe(true)
    expect(m.calls.find((c) => c.table === "lessons" && c.op === "insert")?.payload).toMatchObject({
      lesson_type: "mixed",
      is_published: false,
    })
  })

  it("refuses to create a lesson already published (it has no content yet)", async () => {
    const m = mockClient()
    const result = await runCreateLesson(form({ moduleId: "m1", title: "Data", isPublished: "true" }), {
      ...admin,
      createSessionClient: m.client,
    })
    expect(result.ok).toBe(false)
    expect(m.calls).toHaveLength(0)
  })

  it("keeps order, type and publish state when an edit does not send them", async () => {
    const m = mockClient()
    const result = await runUpdateLesson(form({ lessonId: "l1", title: "Renamed" }), {
      ...admin,
      createSessionClient: m.client,
    })
    expect(result.ok).toBe(true)
    const payload = m.calls.find((c) => c.table === "lessons" && c.op === "update")?.payload as Record<string, unknown>
    expect(payload).toEqual({ title: "Renamed", description: null })
  })

  it("blocks publishing a lesson that has no content", async () => {
    const m = mockClient({ count: 0 })
    const result = await runSetLessonPublished(form({ lessonId: "l1", isPublished: "true" }), {
      ...admin,
      createSessionClient: m.client,
    })
    expect(result.ok).toBe(false)
    if (!result.ok) expect(result.message).toMatch(/before publishing/)
    expect(m.calls.some((c) => c.op === "update")).toBe(false)
  })

  it("allows unpublishing without checking content", async () => {
    const m = mockClient({ count: 0 })
    const result = await runSetLessonPublished(form({ lessonId: "l1", isPublished: "false" }), {
      ...admin,
      createSessionClient: m.client,
    })
    expect(result.ok).toBe(true)
  })

  it("updates the lesson type from its content after adding a video", async () => {
    const m = mockClient({ rows: { lesson_materials: [{ material_type: "video" }] } })
    const result = await runCreateMaterial(
      form({ lessonId: "lesson-1", title: "Lecture", materialType: "video", externalUrl: "https://youtu.be/OAx_6-wdslM" }),
      { ...admin, createSessionClient: m.client },
    )
    expect(result.ok).toBe(true)
    expect(m.calls.find((c) => c.table === "lessons" && c.op === "update")?.payload).toEqual({ lesson_type: "video" })
  })

  it("marks the lesson mixed when content kinds differ, and keeps content order on edit", async () => {
    const m = mockClient({ rows: { lesson_materials: [{ material_type: "video" }, { material_type: "text" }] } })
    const result = await runUpdateMaterial(
      form({ materialId: "mat-1", title: "Notes", materialType: "text", content: "Hello" }),
      { ...admin, createSessionClient: m.client },
    )
    expect(result.ok).toBe(true)
    const materialUpdate = m.calls.find((c) => c.table === "lesson_materials" && c.op === "update")?.payload as Record<
      string,
      unknown
    >
    expect(materialUpdate).not.toHaveProperty("sort_order")
    expect(m.calls.find((c) => c.table === "lessons" && c.op === "update")?.payload).toEqual({ lesson_type: "mixed" })
  })
})
