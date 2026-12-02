import { describe, expect, it } from "vitest"

import {
  defaultDraftQuery,
  deleteAdmissionDraft,
  deleteStaleAdmissionDrafts,
  isStaleDraft,
  listAdmissionDrafts,
  pageDrafts,
  parseDraftListQuery,
  resumeStepFor,
  type AdmissionDraftSummary,
} from "@/lib/admin/student-registration/drafts"
import {
  emptyAdmissionFormState,
  type AdmissionFormState,
  type RegistrationFormOptions,
} from "@/lib/admin/student-registration/types"
import type { PortalSession } from "@/lib/auth/access"

const OPTIONS = {
  faculties: [],
  departments: [],
  programs: [],
  academicYears: [],
  semesters: [],
} as unknown as RegistrationFormOptions

function session(roles: PortalSession["roles"]): PortalSession {
  return { userId: "u1", email: "a@ppc.test", roles, displayName: "A", initials: "A", mustChangePassword: false }
}

const admin = async () => session(["admin"])

/** Minimal Supabase stand-in: records every call so tests can assert what was touched. */
function mockClient(state: {
  record?: { id: string; status: string } | null
  docs?: { id: string; storage_path: string }[]
  deleteCount?: number
  staleIds?: string[]
}) {
  const calls: string[] = []
  const builder = (table: string) => {
    let op = "select"
    const chain: Record<string, unknown> = {
      select: () => chain,
      eq: () => chain,
      in: () => chain,
      lte: () => chain,
      range: () => chain,
      order: () => chain,
      delete: () => {
        op = "delete"
        calls.push(`delete:${table}`)
        return chain
      },
      maybeSingle: async () => ({ data: state.record ?? null, error: null }),
      then: (resolve: (value: unknown) => void) => {
        if (op === "delete") {
          resolve({ error: null, count: table === "admission_records" ? (state.deleteCount ?? 1) : 1 })
        } else if (table === "admission_documents") {
          resolve({ data: state.docs ?? [], error: null })
        } else {
          resolve({ data: state.staleIds?.map((id) => ({ id })) ?? [], error: null })
        }
      },
    }
    return chain
  }
  return { client: { from: builder } as never, calls }
}

describe("resumeStepFor", () => {
  it("starts at personal for a blank draft", () => {
    expect(resumeStepFor(emptyAdmissionFormState(), OPTIONS, [])).toBe("personal")
  })

  it("moves past personal once that step is valid", () => {
    const form: AdmissionFormState = {
      ...emptyAdmissionFormState(),
      firstName: "Amina",
      lastName: "Test",
      gender: "female",
      dateOfBirth: "2003-08-21",
      nationality: "Somali",
    }
    expect(resumeStepFor(form, OPTIONS, [])).toBe("contact")
  })
})

describe("listAdmissionDrafts", () => {
  it("refuses non-admins without querying", async () => {
    let queried = false
    const result = await listAdmissionDrafts(
      {},
      {
        loadSession: async () => session(["instructor"]),
        createSessionClient: async () => {
          queried = true
          return mockClient({}).client
        },
      },
    )
    expect(result.ok).toBe(false)
    expect(queried).toBe(false)
  })
})

describe("deleteAdmissionDraft", () => {
  it("refuses non-admins", async () => {
    const result = await deleteAdmissionDraft("d1", { loadSession: async () => session(["student"]) })
    expect(result).toMatchObject({ ok: false, code: "forbidden" })
  })

  it("refuses anything that is not a draft", async () => {
    const { client, calls } = mockClient({ record: { id: "d1", status: "registered" } })
    const result = await deleteAdmissionDraft("d1", { loadSession: admin, createSessionClient: async () => client })
    expect(result).toMatchObject({ ok: false, code: "conflict" })
    expect(calls).toEqual([])
  })

  it("removes documents and their files before the draft itself", async () => {
    const removed: string[] = []
    const { client, calls } = mockClient({
      record: { id: "d1", status: "draft" },
      docs: [
        { id: "doc1", storage_path: "admin/x/photo/a.jpg" },
        { id: "doc2", storage_path: "admin/x/transcript/b.pdf" },
      ],
    })
    const result = await deleteAdmissionDraft("d1", {
      loadSession: admin,
      createSessionClient: async () => client,
      removeStorage: async (path) => {
        removed.push(path)
        return { removed: true }
      },
    })
    expect(result).toMatchObject({ ok: true, orphanStoragePaths: [] })
    expect(calls).toEqual(["delete:admission_documents", "delete:admission_documents", "delete:admission_records"])
    expect(removed).toEqual(["admin/x/photo/a.jpg", "admin/x/transcript/b.pdf"])
  })

  it("reports files that could not be removed from storage", async () => {
    const { client } = mockClient({
      record: { id: "d1", status: "draft" },
      docs: [{ id: "doc1", storage_path: "admin/x/photo/a.jpg" }],
    })
    const result = await deleteAdmissionDraft("d1", {
      loadSession: admin,
      createSessionClient: async () => client,
      removeStorage: async (path) => ({ removed: false, orphanPath: path }),
    })
    expect(result).toMatchObject({ ok: true, orphanStoragePaths: ["admin/x/photo/a.jpg"] })
  })

  it("fails when RLS blocks the final delete", async () => {
    const { client } = mockClient({ record: { id: "d1", status: "draft" }, deleteCount: 0 })
    const result = await deleteAdmissionDraft("d1", { loadSession: admin, createSessionClient: async () => client })
    expect(result).toMatchObject({ ok: false, code: "db_error" })
  })
})

function draft(id: string, overrides: Partial<AdmissionDraftSummary> = {}): AdmissionDraftSummary {
  return {
    id,
    name: null,
    email: null,
    resumeStep: "personal",
    completedSteps: 0,
    documentCount: 0,
    createdAt: "2026-11-01T00:00:00Z",
    updatedAt: "2026-11-01T00:00:00Z",
    isStale: false,
    ...overrides,
  }
}

describe("isStaleDraft", () => {
  const now = new Date("2026-12-31T00:00:00Z")
  it("flags drafts untouched for 30+ days", () => {
    expect(isStaleDraft("2026-12-01T00:00:00Z", now)).toBe(true)
    expect(isStaleDraft("2026-12-02T00:00:00Z", now)).toBe(false)
    expect(isStaleDraft("not a date", now)).toBe(false)
  })
})

describe("parseDraftListQuery", () => {
  it("reads search, sort, page and stale filter from the URL", () => {
    expect(parseDraftListQuery({ q: "  amina ", sort: "progress_desc", page: "3", stale: "1" })).toMatchObject({
      search: "amina",
      sort: "progress_desc",
      page: 3,
      staleOnly: true,
    })
  })

  it("falls back to defaults for unknown values", () => {
    expect(parseDraftListQuery({ sort: "drop table", page: "-2" })).toMatchObject({
      sort: "updated_desc",
      page: 1,
      staleOnly: false,
    })
  })
})

describe("pageDrafts", () => {
  const all = [
    draft("a", { name: "Amina Test", updatedAt: "2026-11-03T00:00:00Z", completedSteps: 1 }),
    draft("b", { name: "Abdulqadir Mohamed", email: "a@x.so", updatedAt: "2026-11-05T00:00:00Z", completedSteps: 6 }),
    draft("c", { name: null, updatedAt: "2026-10-01T00:00:00Z", isStale: true }),
  ]

  it("sorts by most recently updated by default and counts stale drafts", () => {
    const page = pageDrafts(all, defaultDraftQuery())
    expect(page.drafts.map((d) => d.id)).toEqual(["b", "a", "c"])
    expect(page).toMatchObject({ total: 3, allCount: 3, staleCount: 1, pageCount: 1 })
  })

  it("matches every search word against name or email", () => {
    expect(pageDrafts(all, { ...defaultDraftQuery(), search: "amina test" }).drafts.map((d) => d.id)).toEqual(["a"])
    expect(pageDrafts(all, { ...defaultDraftQuery(), search: "a@x" }).drafts.map((d) => d.id)).toEqual(["b"])
  })

  it("sorts by progress and filters stale only", () => {
    expect(pageDrafts(all, { ...defaultDraftQuery(), sort: "progress_desc" }).drafts[0]?.id).toBe("b")
    expect(pageDrafts(all, { ...defaultDraftQuery(), staleOnly: true }).drafts.map((d) => d.id)).toEqual(["c"])
  })

  it("pages results and clamps an out-of-range page", () => {
    const many = Array.from({ length: 45 }, (_, i) =>
      draft(`d${i}`, { updatedAt: `2026-11-${String((i % 28) + 1).padStart(2, "0")}T00:00:00Z` }),
    )
    const last = pageDrafts(many, { ...defaultDraftQuery(), page: 99 })
    expect(last).toMatchObject({ page: 3, pageCount: 3, total: 45 })
    expect(last.drafts).toHaveLength(5)
  })
})

describe("deleteStaleAdmissionDrafts", () => {
  it("refuses non-admins", async () => {
    const result = await deleteStaleAdmissionDrafts({ loadSession: async () => session(["student"]) })
    expect(result.ok).toBe(false)
  })

  it("deletes each stale draft and reports the count", async () => {
    const { client, calls } = mockClient({ record: { id: "x", status: "draft" }, staleIds: ["s1", "s2"] })
    const result = await deleteStaleAdmissionDrafts({ loadSession: admin, createSessionClient: async () => client })
    expect(result).toMatchObject({ ok: true, deleted: 2, failed: 0 })
    expect(calls.filter((c) => c === "delete:admission_records")).toHaveLength(2)
  })
})
