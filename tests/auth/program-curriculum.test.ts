import { describe, expect, it } from "vitest"

import type { PortalSession } from "@/lib/auth/access"
import {
  filterCurriculumPrograms,
  groupCurriculumBySemester,
  parseSemesterNumber,
  semesterLabel,
  type CurriculumItem,
  type CurriculumProgramSummary,
} from "@/lib/admin/curriculum-shared"
import {
  runAddCurriculumCourse,
  runRemoveCurriculumCourse,
  runSetProgramSemesterCount,
  runUpdateCurriculumPlacement,
} from "@/lib/admin/curriculum-mutations"

function session(roles: PortalSession["roles"]): PortalSession {
  return {
    userId: "admin-1",
    email: "admin@example.com",
    roles,
    displayName: "Admin",
    initials: "A",
    mustChangePassword: false,
  }
}

function form(entries: Record<string, string>): FormData {
  const data = new FormData()
  for (const [key, value] of Object.entries(entries)) data.set(key, value)
  return data
}

type Call = { table: string; op: string; payload?: unknown; filters: Array<[string, unknown]> }

/** Minimal chainable Supabase stub: records writes and answers from canned rows. */
function mockClient(answers: {
  insertId?: Record<string, string | null>
  topSort?: number
  highestSemester?: number
  updateRows?: number
  deleteRows?: number
  insertError?: Record<string, { code: string; message: string }>
}) {
  const calls: Call[] = []
  const client = {
    from(table: string) {
      const call: Call = { table, op: "select", filters: [] }
      calls.push(call)
      const result = () => {
        if (call.op === "insert") {
          const err = answers.insertError?.[table]
          if (err) return { data: null, error: err }
          const id = answers.insertId?.[table] ?? `${table}-id`
          return { data: id ? { id } : null, error: null }
        }
        if (call.op === "update") {
          return { data: Array.from({ length: answers.updateRows ?? 1 }, () => ({ id: "x" })), error: null }
        }
        if (call.op === "delete") {
          return { data: Array.from({ length: answers.deleteRows ?? 1 }, () => ({ id: "x" })), error: null }
        }
        if (table === "program_courses" && call.filters.some(([k]) => k === "order:semester_number")) {
          return { data: answers.highestSemester ? [{ semester_number: answers.highestSemester }] : [], error: null }
        }
        return { data: answers.topSort ? [{ sort_order: answers.topSort }] : [], error: null }
      }
      const builder: Record<string, unknown> = {
        insert(payload: unknown) {
          call.op = "insert"
          call.payload = payload
          return builder
        },
        update(payload: unknown) {
          call.op = "update"
          call.payload = payload
          return builder
        },
        delete() {
          call.op = "delete"
          return builder
        },
        select() {
          return builder
        },
        eq(key: string, value: unknown) {
          call.filters.push([key, value])
          return builder
        },
        order(key: string) {
          call.filters.push([`order:${key}`, true])
          return builder
        },
        limit() {
          return builder
        },
        maybeSingle() {
          return Promise.resolve(result())
        },
        then(resolve: (v: unknown) => unknown, reject?: (e: unknown) => unknown) {
          return Promise.resolve(result()).then(resolve, reject)
        },
      }
      return builder
    },
  }
  return { client, calls }
}

const admin = { loadSession: async () => session(["admin"]) }

function item(partial: Partial<CurriculumItem> & { code: string }): CurriculumItem {
  return {
    id: partial.code,
    courseId: `c-${partial.code}`,
    title: partial.code,
    credits: 3,
    courseStatus: "active",
    courseType: "core",
    programCourseType: null,
    semesterNumber: 1,
    isRequired: true,
    sortOrder: 1,
    instructorName: null,
    ...partial,
  }
}

describe("curriculum shared helpers", () => {
  it("labels semesters like Academic Management", () => {
    expect(semesterLabel(1)).toBe("Semester 1")
    expect(semesterLabel(6)).toBe("Semester 6")
  })

  it("parses semester numbers within 1..12", () => {
    expect(parseSemesterNumber("")).toBeNull()
    expect(parseSemesterNumber("3")).toBe(3)
    expect(parseSemesterNumber("0")).toBeUndefined()
    expect(parseSemesterNumber("13")).toBeUndefined()
    expect(parseSemesterNumber("2.5")).toBeUndefined()
  })

  it("groups by semester with counts, credits and practicals, keeping empty semesters", () => {
    const items = [
      item({ code: "B", semesterNumber: 1, sortOrder: 2, credits: 4, courseType: "practical" }),
      item({ code: "A", semesterNumber: 1, sortOrder: 1 }),
      item({ code: "C", semesterNumber: 3, sortOrder: 3 }),
      item({ code: "D", semesterNumber: null, sortOrder: 4 }),
    ]
    const { semesters, unplaced } = groupCurriculumBySemester(items, 4)
    expect(semesters.map((s) => s.number)).toEqual([1, 2, 3, 4])
    expect(semesters[0]).toMatchObject({ courseCount: 2, credits: 7, practicalCount: 1 })
    expect(semesters[0].items.map((i) => i.code)).toEqual(["A", "B"])
    expect(semesters[1].courseCount).toBe(0)
    expect(unplaced.map((i) => i.code)).toEqual(["D"])
  })

  it("widens the semester count to fit courses placed beyond it", () => {
    const { semesters } = groupCurriculumBySemester([item({ code: "X", semesterNumber: 5 })], 2)
    expect(semesters).toHaveLength(5)
  })

  it("filters programs by faculty, department, level, status and text", () => {
    const base: CurriculumProgramSummary = {
      id: "p1",
      code: "DN",
      name: "Diploma in Nursing",
      programType: "diploma",
      programTypeLabel: "Diploma",
      status: "active",
      duration: null,
      semesterCount: 6,
      departmentId: "d1",
      departmentName: "Dip Nursing",
      facultyId: "f1",
      facultyName: "Faculty of Health Science",
      courseCount: 33,
      totalCredits: 103,
    }
    const other = { ...base, id: "p2", code: "BBA", name: "Business", programType: "bachelor", facultyId: "f2", departmentId: "d2", facultyName: "Business", departmentName: "BA", status: "inactive" as const }
    const empty = { query: "", facultyId: "", departmentId: "", programType: "", status: "" }
    expect(filterCurriculumPrograms([base, other], empty)).toHaveLength(2)
    expect(filterCurriculumPrograms([base, other], { ...empty, facultyId: "f1" }).map((p) => p.code)).toEqual(["DN"])
    expect(filterCurriculumPrograms([base, other], { ...empty, programType: "bachelor" }).map((p) => p.code)).toEqual(["BBA"])
    expect(filterCurriculumPrograms([base, other], { ...empty, status: "inactive" }).map((p) => p.code)).toEqual(["BBA"])
    expect(filterCurriculumPrograms([base, other], { ...empty, query: "health" }).map((p) => p.code)).toEqual(["DN"])
  })
})

describe("curriculum mutations", () => {
  it("rejects non-admin callers", async () => {
    const result = await runAddCurriculumCourse(form({ programId: "p1", courseId: "c1", semesterNumber: "1" }), {
      loadSession: async () => session(["student"]),
    })
    expect(result.ok).toBe(false)
    if (!result.ok) expect(result.code).toBe("forbidden")
  })

  it("adds an existing course to a semester after the last sort order", async () => {
    const { client, calls } = mockClient({ topSort: 33 })
    const result = await runAddCurriculumCourse(
      form({ programId: "p1", mode: "existing", courseId: "c1", semesterNumber: "2", courseType: "practical" }),
      { ...admin, createSessionClient: async () => client as never },
    )
    expect(result.ok).toBe(true)
    const insert = calls.find((c) => c.op === "insert")
    expect(insert?.table).toBe("program_courses")
    expect(insert?.payload).toMatchObject({
      program_id: "p1",
      course_id: "c1",
      semester_number: 2,
      course_type: "practical",
      is_required: true,
      sort_order: 34,
    })
  })

  it("creates a new master course, then links it (practical stays program-specific)", async () => {
    const { client, calls } = mockClient({ insertId: { courses: "new-course" } })
    const result = await runAddCurriculumCourse(
      form({
        programId: "p1",
        mode: "new",
        code: "dn134",
        title: "Community Nursing",
        credits: "4",
        semesterNumber: "6",
        courseType: "practical",
      }),
      { ...admin, createSessionClient: async () => client as never },
    )
    expect(result.ok).toBe(true)
    const inserts = calls.filter((c) => c.op === "insert")
    expect(inserts[0]).toMatchObject({
      table: "courses",
      payload: { code: "DN134", title: "Community Nursing", credits: 4, status: "active", course_type: "core" },
    })
    expect(inserts[1]).toMatchObject({
      table: "program_courses",
      payload: { course_id: "new-course", semester_number: 6, course_type: "practical" },
    })
  })

  it("validates new course code, credits and semester before writing", async () => {
    const { client, calls } = mockClient({})
    const deps = { ...admin, createSessionClient: async () => client as never }
    const bad = await runAddCurriculumCourse(form({ programId: "p1", mode: "new", code: "1x", title: "T", semesterNumber: "1" }), deps)
    expect(bad.ok).toBe(false)
    const badSemester = await runAddCurriculumCourse(form({ programId: "p1", courseId: "c1", semesterNumber: "14" }), deps)
    expect(badSemester.ok).toBe(false)
    const badCredits = await runAddCurriculumCourse(
      form({ programId: "p1", mode: "new", code: "DN140", title: "Title", credits: "-1", semesterNumber: "1" }),
      deps,
    )
    expect(badCredits.ok).toBe(false)
    expect(calls.filter((c) => c.op === "insert")).toHaveLength(0)
  })

  it("reports a duplicate course code clearly", async () => {
    const { client } = mockClient({ insertError: { courses: { code: "23505", message: "duplicate key" } } })
    const result = await runAddCurriculumCourse(
      form({ programId: "p1", mode: "new", code: "DN101", title: "Again", credits: "3", semesterNumber: "1" }),
      { ...admin, createSessionClient: async () => client as never },
    )
    expect(result.ok).toBe(false)
    if (!result.ok) expect(result.code).toBe("duplicate")
  })

  it("updates placement and allows clearing the semester", async () => {
    const { client, calls } = mockClient({})
    const result = await runUpdateCurriculumPlacement(
      form({ programCourseId: "pc1", semesterNumber: "", courseType: "elective", isRequired: "false" }),
      { ...admin, createSessionClient: async () => client as never },
    )
    expect(result.ok).toBe(true)
    expect(calls[0]).toMatchObject({
      table: "program_courses",
      op: "update",
      payload: { semester_number: null, course_type: "elective", is_required: false },
      filters: [["id", "pc1"]],
    })
  })

  it("removes only the program_courses row", async () => {
    const { client, calls } = mockClient({})
    const result = await runRemoveCurriculumCourse(form({ programCourseId: "pc1" }), {
      ...admin,
      createSessionClient: async () => client as never,
    })
    expect(result.ok).toBe(true)
    expect(calls).toHaveLength(1)
    expect(calls[0]).toMatchObject({ table: "program_courses", op: "delete" })
  })

  it("refuses to shrink semesters below the highest one in use", async () => {
    const { client, calls } = mockClient({ highestSemester: 6 })
    const result = await runSetProgramSemesterCount(form({ programId: "p1", semesterCount: "5" }), {
      ...admin,
      createSessionClient: async () => client as never,
    })
    expect(result.ok).toBe(false)
    expect(calls.some((c) => c.op === "update")).toBe(false)

    const grow = await runSetProgramSemesterCount(form({ programId: "p1", semesterCount: "7" }), {
      ...admin,
      createSessionClient: async () => client as never,
    })
    expect(grow.ok).toBe(true)
  })
})
