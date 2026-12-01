import { readFileSync } from "node:fs"
import { join } from "node:path"
import { describe, expect, it } from "vitest"

import type { PortalSession } from "@/lib/auth/access"
import {
  runGenerateInvoices,
  runPreviewInvoiceGeneration,
} from "@/lib/admin/invoice-generate"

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
  fee?: Record<string, unknown> | null
  enrollments?: Record<string, unknown>[]
  existingInvoices?: Array<{ enrollment_id: string; status: string }>
  feeError?: { code?: string; message?: string } | null
  enrollmentError?: { code?: string; message?: string } | null
  rpcError?: { code?: string; message?: string } | null
  rpcPayload?: Record<string, unknown> | null
  rpcCalls: Record<string, unknown>[]
}

function createMockSessionClient(state: MockState) {
  return {
    from(table: string) {
      if (table === "fee_structures") {
        return {
          select() {
            return {
              eq() {
                return {
                  maybeSingle: async () => ({
                    data: state.fee ?? null,
                    error: state.feeError ?? null,
                  }),
                }
              },
            }
          },
        }
      }
      if (table === "enrollments") {
        const builder: Record<string, unknown> = {}
        const run = async () => ({
          data: state.enrollments ?? [],
          error: state.enrollmentError ?? null,
        })
        builder.select = () => builder
        builder.eq = () => builder
        builder.in = () => builder
        builder.then = (resolve: (value: unknown) => unknown) => resolve(run())
        // supabase client awaits the builder directly
        Object.assign(builder, {
          then: (
            onfulfilled: (value: {
              data: Record<string, unknown>[]
              error: { code?: string; message?: string } | null
            }) => unknown,
          ) => Promise.resolve(run()).then(onfulfilled),
        })
        return builder
      }
      if (table === "invoices") {
        const builder: Record<string, unknown> = {}
        builder.select = () => builder
        builder.eq = () => builder
        builder.in = () => builder
        builder.neq = () => builder
        Object.assign(builder, {
          then: (
            onfulfilled: (value: {
              data: Array<{ enrollment_id: string; status: string }>
              error: null
            }) => unknown,
          ) =>
            Promise.resolve({
              data: state.existingInvoices ?? [],
              error: null,
            }).then(onfulfilled),
        })
        return builder
      }
      throw new Error(`Unexpected table ${table}`)
    },
    rpc(name: string, args: Record<string, unknown>) {
      state.rpcCalls.push({ name, args })
      return Promise.resolve({
        data: state.rpcError ? null : state.rpcPayload,
        error: state.rpcError ?? null,
      })
    },
  }
}

function previewForm(overrides: Record<string, string> = {}): FormData {
  const fd = new FormData()
  const values = {
    feeStructureId: "fee-1",
    academicYearId: "",
    semesterId: "",
    enrollmentIds: "",
    dueDate: "2026-10-30",
    description: "Semester Fee",
    ...overrides,
  }
  for (const [key, value] of Object.entries(values)) {
    fd.set(key, value)
  }
  return fd
}

const activeEnrollment = {
  id: "enr-1",
  student_id: "student-1",
  program_id: "prog-1",
  academic_year_id: "year-1",
  semester_id: "sem-1",
  status: "active",
  student_profiles: {
    user_id: "student-1",
    student_number: "PPC-2026-001",
    profiles: { full_name: "Amina Hassan" },
  },
  programs: { id: "prog-1", code: "BCS", name: "Bachelor of Computer Science" },
  academic_years: { id: "year-1", name: "Year 1" },
  semesters: { id: "sem-1", name: "Semester 1" },
}

describe("invoice generation preview", () => {
  it("rejects non-admin callers", async () => {
    const result = await runPreviewInvoiceGeneration(previewForm(), {
      loadSession: async () => session(["student"]),
    })
    expect(result.ok).toBe(false)
    if (!result.ok) expect(result.code).toBe("forbidden")
  })

  it("requires an active fee structure", async () => {
    const result = await runPreviewInvoiceGeneration(previewForm(), {
      loadSession: async () => session(["admin"]),
      createSessionClient: async () =>
        createMockSessionClient({
          fee: {
            id: "fee-1",
            name: "Semester Fee",
            program_id: "prog-1",
            amount: 150,
            currency: "USD",
            status: "inactive",
          },
          rpcCalls: [],
        }) as never,
    })
    expect(result.ok).toBe(false)
    if (!result.ok) expect(result.code).toBe("validation")
  })

  it("skips inactive enrollments and existing open invoices", async () => {
    const state: MockState = {
      fee: {
        id: "fee-1",
        name: "Semester Fee",
        program_id: "prog-1",
        amount: 150,
        currency: "USD",
        status: "active",
      },
      enrollments: [
        activeEnrollment,
        {
          ...activeEnrollment,
          id: "enr-2",
          status: "pending",
          student_profiles: {
            user_id: "student-2",
            student_number: "PPC-2026-002",
            profiles: { full_name: "Pending Student" },
          },
        },
        {
          ...activeEnrollment,
          id: "enr-3",
          student_profiles: {
            user_id: "student-3",
            student_number: "PPC-2026-003",
            profiles: { full_name: "Already Invoiced" },
          },
        },
      ],
      existingInvoices: [{ enrollment_id: "enr-3", status: "unpaid" }],
      rpcCalls: [],
    }

    const result = await runPreviewInvoiceGeneration(previewForm(), {
      loadSession: async () => session(["admin"]),
      createSessionClient: async () => createMockSessionClient(state) as never,
    })
    expect(result.ok).toBe(true)
    if (!result.ok) return
    expect(result.preview.eligibleCount).toBe(1)
    expect(result.preview.eligible[0]?.enrollmentId).toBe("enr-1")
    expect(result.preview.totalAmount).toBe(150)
    expect(result.preview.skippedCount).toBe(2)
    expect(
      result.preview.skipped.some((item) =>
        item.reason.includes("not active"),
      ),
    ).toBe(true)
    expect(
      result.preview.skipped.some((item) =>
        item.reason.includes("already exists"),
      ),
    ).toBe(true)
  })
})

describe("invoice generation confirm", () => {
  it("calls admin_generate_invoices with eligible enrollment ids only", async () => {
    const state: MockState = {
      fee: {
        id: "fee-1",
        name: "Semester Fee",
        program_id: "prog-1",
        amount: 150,
        currency: "USD",
        status: "active",
      },
      enrollments: [activeEnrollment],
      existingInvoices: [],
      rpcCalls: [],
      rpcPayload: {
        feeStructureId: "fee-1",
        feeName: "Semester Fee",
        amount: 150,
        currency: "USD",
        createdCount: 1,
        skippedCount: 0,
        totalAmount: 150,
        created: [
          {
            id: "inv-1",
            invoiceNumber: "INV-2026-001",
            enrollmentId: "enr-1",
            studentUserId: "student-1",
            studentNumber: "PPC-2026-001",
            studentName: "Amina Hassan",
            amount: 150,
          },
        ],
        skipped: [],
      },
    }

    const result = await runGenerateInvoices(previewForm(), {
      loadSession: async () => session(["admin"]),
      createSessionClient: async () => createMockSessionClient(state) as never,
    })
    expect(result.ok).toBe(true)
    if (!result.ok) return
    expect(result.result.createdCount).toBe(1)
    expect(result.result.created[0]?.invoiceNumber).toBe("INV-2026-001")
    expect(state.rpcCalls[0]).toMatchObject({
      name: "admin_generate_invoices",
      args: {
        p_fee_structure_id: "fee-1",
        p_enrollment_ids: ["enr-1"],
        p_description: "Semester Fee",
        p_due_date: "2026-10-30",
      },
    })
    // Never send amount_paid from the client path.
    expect(JSON.stringify(state.rpcCalls[0]?.args)).not.toMatch(/amount_paid/)
  })

  it("reports migration_required when RPC is missing", async () => {
    const state: MockState = {
      fee: {
        id: "fee-1",
        name: "Semester Fee",
        program_id: "prog-1",
        amount: 150,
        currency: "USD",
        status: "active",
      },
      enrollments: [activeEnrollment],
      existingInvoices: [],
      rpcCalls: [],
      rpcError: {
        code: "42883",
        message: 'function public.admin_generate_invoices(...) does not exist',
      },
    }
    const result = await runGenerateInvoices(previewForm(), {
      loadSession: async () => session(["admin"]),
      createSessionClient: async () => createMockSessionClient(state) as never,
    })
    expect(result.ok).toBe(false)
    if (!result.ok) {
      expect(result.code).toBe("migration_required")
      expect(result.message).toMatch(/20261016170000/)
    }
  })
})

describe("invoice generation migration SQL", () => {
  it("adds open enrollment+fee uniqueness and admin RPC without anon/delete", () => {
    const sql = readFileSync(
      join(
        ROOT,
        "supabase/migrations/20261016170000_invoice_generation_idempotency.sql",
      ),
      "utf8",
    )
    expect(sql).toMatch(/invoices_enrollment_fee_open_uidx/)
    expect(sql).toMatch(/status <> 'cancelled'/)
    expect(sql).toMatch(/create or replace function public\.admin_generate_invoices/)
    expect(sql).toMatch(/security invoker/)
    expect(sql).toMatch(/is_admin\(\)/)
    expect(sql).toMatch(/grant execute on function public\.admin_generate_invoices/)
    expect(sql).toMatch(/to authenticated/)
    const body = sql
      .split("\n")
      .filter((line) => !line.trimStart().startsWith("--"))
      .join("\n")
    expect(body).not.toMatch(/grant delete/i)
    expect(body).not.toMatch(/to anon/)
    expect(body).not.toMatch(/amount_paid/)
    expect(body).not.toMatch(/service_role/)
  })
})
