import { readFileSync } from "node:fs"
import { join } from "node:path"
import { describe, expect, it } from "vitest"

import type { PortalSession } from "@/lib/auth/access"
import {
  manualPaymentSuccessMessage,
  runRecordManualPayment,
} from "@/lib/admin/payment-mutations"
import {
  ADMIN_CONFIRMED_LABEL,
  displayPaymentProvider,
  isAdminConfirmedPaymentReference,
  mapPaymentMethod,
  mapPaymentStatus,
  toDbPaymentMethod,
} from "@/lib/admin/payment-shared"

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
  invoice?: Record<string, unknown> | null
  invoiceError?: { code?: string; message?: string } | null
  rpcError?: { code?: string; message?: string } | null
  rpcPayload?: Record<string, unknown> | null
  rpcCalls: Record<string, unknown>[]
}

function createMockSessionClient(state: MockState) {
  return {
    from(table: string) {
      if (table === "invoices") {
        return {
          select() {
            return {
              eq() {
                return {
                  maybeSingle: async () => ({
                    data: state.invoice ?? null,
                    error: state.invoiceError ?? null,
                  }),
                }
              },
            }
          },
        }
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

function paymentForm(overrides: Record<string, string> = {}): FormData {
  const fd = new FormData()
  const values = {
    invoiceId: "inv-1",
    amount: "50",
    paymentMethod: "Sahal",
    paymentReference: "",
    ...overrides,
  }
  for (const [key, value] of Object.entries(values)) {
    fd.set(key, value)
  }
  return fd
}

describe("payment mapping", () => {
  it("maps methods and statuses", () => {
    expect(mapPaymentMethod("evc_plus")).toBe("EVC Plus")
    expect(toDbPaymentMethod("EVC Plus")).toBe("evc_plus")
    expect(mapPaymentStatus("successful")).toBe("Successful")
    expect(mapPaymentStatus("pending")).toBe("Pending")
  })

  it("labels ADMIN-PAY- references as admin-confirmed, not Waafi-confirmed", () => {
    expect(isAdminConfirmedPaymentReference("ADMIN-PAY-2026-001")).toBe(true)
    expect(isAdminConfirmedPaymentReference("admin-pay-2026-002")).toBe(true)
    expect(isAdminConfirmedPaymentReference("PAY-WAAFI-001")).toBe(false)
    expect(isAdminConfirmedPaymentReference("OFFICE-RECEIPT-9")).toBe(false)
    expect(ADMIN_CONFIRMED_LABEL).toBe("Admin-confirmed")
    expect(displayPaymentProvider("ADMIN-PAY-2026-001", "Waafi")).toBe(
      "Manual (not provider-confirmed)",
    )
    expect(displayPaymentProvider("ADMIN-PAY-2026-001", "Waafi")).not.toBe(
      "Waafi",
    )
    expect(displayPaymentProvider("PAY-OTHER-1", "Waafi")).toBe("Waafi")
  })

  it("builds success copy only when RPC confirms admin_manual", () => {
    expect(
      manualPaymentSuccessMessage({
        confirmationSource: "admin_manual",
        providerConfirmed: false,
      }),
    ).toMatch(/not provider-confirmed/i)
    expect(
      manualPaymentSuccessMessage({
        confirmationSource: "admin_manual",
        providerConfirmed: false,
      }),
    ).not.toMatch(/provider confirmed the payment/i)

    // Absent / unexpected fields must never claim provider confirmation.
    expect(manualPaymentSuccessMessage({})).toBe(
      "Payment recorded and settled successfully.",
    )
    expect(
      manualPaymentSuccessMessage({ confirmationSource: "admin_manual" }),
    ).toBe("Payment recorded and settled successfully.")
    expect(
      manualPaymentSuccessMessage({
        confirmationSource: "something_else",
        providerConfirmed: false,
      }),
    ).toBe("Payment recorded and settled successfully.")
    expect(
      manualPaymentSuccessMessage({
        confirmationSource: "admin_manual",
        providerConfirmed: true,
      }),
    ).toBe("Payment recorded and settled successfully.")
    for (const message of [
      manualPaymentSuccessMessage({}),
      manualPaymentSuccessMessage({ confirmationSource: "admin_manual" }),
      manualPaymentSuccessMessage({ providerConfirmed: false }),
    ]) {
      expect(message.toLowerCase()).not.toMatch(/provider-confirmed/)
      expect(message.toLowerCase()).not.toMatch(/waafi confirmed/)
    }
  })
})

describe("record manual payment", () => {
  it("rejects non-admin callers", async () => {
    const result = await runRecordManualPayment(paymentForm(), {
      loadSession: async () => session(["student"]),
    })
    expect(result.ok).toBe(false)
    if (!result.ok) expect(result.code).toBe("forbidden")
  })

  it("rejects amounts above DB balance", async () => {
    const result = await runRecordManualPayment(paymentForm({ amount: "200" }), {
      loadSession: async () => session(["admin"]),
      createSessionClient: async () =>
        createMockSessionClient({
          invoice: {
            id: "inv-1",
            amount: 150,
            amount_paid: 0,
            balance: 150,
            status: "unpaid",
            currency: "USD",
          },
          rpcCalls: [],
        }) as never,
    })
    expect(result.ok).toBe(false)
    if (!result.ok) {
      expect(result.code).toBe("validation")
      expect(result.message).toMatch(/exceeds outstanding/i)
    }
  })

  it("rejects paid invoices", async () => {
    const result = await runRecordManualPayment(paymentForm(), {
      loadSession: async () => session(["admin"]),
      createSessionClient: async () =>
        createMockSessionClient({
          invoice: {
            id: "inv-1",
            amount: 150,
            amount_paid: 150,
            balance: 0,
            status: "paid",
            currency: "USD",
          },
          rpcCalls: [],
        }) as never,
    })
    expect(result.ok).toBe(false)
    if (!result.ok) expect(result.code).toBe("validation")
  })

  it("calls admin_record_manual_payment without amount_paid payload", async () => {
    const state: MockState = {
      invoice: {
        id: "inv-1",
        amount: 150,
        amount_paid: 0,
        balance: 150,
        status: "unpaid",
        currency: "USD",
      },
      rpcCalls: [],
      rpcPayload: {
        id: "pay-1",
        paymentReference: "ADMIN-PAY-2026-001",
        invoiceId: "inv-1",
        amount: 50,
        status: "successful",
        confirmationSource: "admin_manual",
        providerConfirmed: false,
      },
    }
    const result = await runRecordManualPayment(paymentForm(), {
      loadSession: async () => session(["admin"]),
      createSessionClient: async () => createMockSessionClient(state) as never,
    })
    expect(result.ok).toBe(true)
    if (result.ok) {
      expect(result.id).toBe("pay-1")
      expect(result.paymentReference).toBe("ADMIN-PAY-2026-001")
      expect(result.message).toMatch(/Admin-confirmed payment recorded and settled/)
      expect(result.message).toMatch(/not provider-confirmed/)
    }
    expect(state.rpcCalls[0]).toMatchObject({
      name: "admin_record_manual_payment",
      args: {
        p_invoice_id: "inv-1",
        p_amount: 50,
        p_payment_method: "sahal",
        p_payment_reference: null,
      },
    })
    expect(JSON.stringify(state.rpcCalls[0]?.args)).not.toMatch(/amount_paid/)
  })

  it("uses generic success when RPC omits confirmation fields", async () => {
    const result = await runRecordManualPayment(paymentForm(), {
      loadSession: async () => session(["admin"]),
      createSessionClient: async () =>
        createMockSessionClient({
          invoice: {
            id: "inv-1",
            amount: 150,
            amount_paid: 0,
            balance: 150,
            status: "unpaid",
            currency: "USD",
          },
          rpcCalls: [],
          rpcPayload: {
            id: "pay-2",
            paymentReference: "CUSTOM-REF-1",
            invoiceId: "inv-1",
          },
        }) as never,
    })
    expect(result.ok).toBe(true)
    if (result.ok) {
      expect(result.message).toBe("Payment recorded and settled successfully.")
      expect(result.message.toLowerCase()).not.toMatch(/provider-confirmed/)
    }
  })

  it("reports migration_required when RPC is missing", async () => {
    const result = await runRecordManualPayment(paymentForm(), {
      loadSession: async () => session(["admin"]),
      createSessionClient: async () =>
        createMockSessionClient({
          invoice: {
            id: "inv-1",
            amount: 150,
            amount_paid: 0,
            balance: 150,
            status: "unpaid",
            currency: "USD",
          },
          rpcCalls: [],
          rpcError: {
            code: "42883",
            message:
              "function public.admin_record_manual_payment(...) does not exist",
          },
        }) as never,
    })
    expect(result.ok).toBe(false)
    if (!result.ok) {
      expect(result.code).toBe("migration_required")
      expect(result.message).toMatch(/20261016180000/)
    }
  })
})

describe("payments migration SQL", () => {
  it("grants select and admin RPC without anon insert/update/delete", () => {
    const sql = readFileSync(
      join(
        ROOT,
        "supabase/migrations/20261016180000_payments_admin_rls_and_record_rpc.sql",
      ),
      "utf8",
    )
    expect(sql).toMatch(/payments_admin_select/)
    expect(sql).toMatch(/grant select on table public\.payments to authenticated/)
    expect(sql).toMatch(/admin_record_manual_payment/)
    expect(sql).toMatch(/security definer/)
    expect(sql).toMatch(/settle_successful_payment/)
    expect(sql).toMatch(/is_admin\(\)/)
    expect(sql).toMatch(/ADMIN-PAY-/)
    expect(sql).toMatch(/confirmationSource/)
    expect(sql).toMatch(/admin_manual/)
    expect(sql).toMatch(/providerConfirmed/)
    const body = sql
      .split("\n")
      .filter((line) => !line.trimStart().startsWith("--"))
      .join("\n")
    expect(body).not.toMatch(/grant delete/i)
    expect(body).not.toMatch(/to anon/)
    expect(body).not.toMatch(/grant insert on table public\.payments/i)
    expect(body).not.toMatch(/grant update on table public\.payments/i)
    expect(body).not.toMatch(/insert into public\.payment_transactions/i)
    expect(body).not.toMatch(/insert into public\.receipts/i)
  })
})
