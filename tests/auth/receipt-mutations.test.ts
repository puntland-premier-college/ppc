import { readFileSync } from "node:fs"
import { join } from "node:path"
import { describe, expect, it } from "vitest"

import {
  ADMIN_CONFIRMED_LABEL,
  isAdminConfirmedPaymentReference,
} from "@/lib/admin/payment-shared"
import { mapReceiptRow } from "@/lib/admin/receipt-shared"

const ROOT = join(__dirname, "../..")
const MIGRATION = join(
  ROOT,
  "supabase/migrations/20261016190000_receipts_issue_rls_and_grants.sql",
)

function sqlBody(sql: string): string {
  return sql
    .split("\n")
    .filter((line) => !line.trimStart().startsWith("--"))
    .join("\n")
}

describe("admin receipts wiring", () => {
  it("list and detail pages load from Supabase helper, not mock data module", () => {
    const page = readFileSync(
      join(ROOT, "app/admin/finance/receipts/page.tsx"),
      "utf8",
    )
    const detail = readFileSync(
      join(ROOT, "app/admin/finance/receipts/[receiptId]/page.tsx"),
      "utf8",
    )
    const list = readFileSync(
      join(ROOT, "components/admin/finance/receipts.tsx"),
      "utf8",
    )
    const lib = readFileSync(join(ROOT, "lib/admin/receipts.ts"), "utf8")

    expect(page).toMatch(/listAdminReceipts/)
    expect(page).toMatch(/force-dynamic/)
    expect(page).not.toMatch(/from ['"]@\/data\/receipts['"]/)
    expect(detail).toMatch(/getAdminReceiptById/)
    expect(detail).not.toMatch(/from ['"]@\/data\/receipts['"]/)
    expect(list).not.toMatch(/from ['"]@\/data\/receipts['"]/)
    expect(list).not.toMatch(/seedReceipts/)
    expect(list).toMatch(/loadError/)
    expect(lib).toMatch(/from\("receipts"\)/)
    expect(lib).toMatch(/createClient/)
    expect(lib).not.toMatch(/SERVICE_ROLE/)
    expect(lib).not.toMatch(/@\/data\/receipts/)
  })
})

describe("receipt mapping", () => {
  it("maps joined receipt fields without inventing provider transaction ids", () => {
    const receipt = mapReceiptRow(
      {
        id: "rec-uuid-1",
        receipt_number: "REC-2026-001",
        payment_id: "pay-uuid-1",
        invoice_id: "inv-uuid-1",
        student_id: "student-user-1",
        amount: 50,
        currency: "USD",
        issued_at: "2026-10-16T12:00:00Z",
      },
      {
        studentNumber: "PPC-2026-148",
        studentName: "Amina Hassan",
        invoiceNumber: "INV-2026-010",
        paymentReference: "ADMIN-PAY-2026-001",
        paymentMethod: "sahal",
      },
    )
    expect(receipt).not.toBeNull()
    expect(receipt?.receiptNumber).toBe("REC-2026-001")
    expect(receipt?.amount).toBe(50)
    expect(receipt?.currency).toBe("USD")
    expect(receipt?.method).toBe("Sahal")
    expect(receipt?.paymentReference).toBe("ADMIN-PAY-2026-001")
    expect(receipt?.transactionReference).toBe("ADMIN-PAY-2026-001")
    expect(receipt?.transactionReference).not.toMatch(/DEMO-TXN/i)
    expect(receipt?.adminConfirmed).toBe(true)
    expect(isAdminConfirmedPaymentReference(receipt?.paymentReference)).toBe(
      true,
    )
    expect(ADMIN_CONFIRMED_LABEL).toBe("Admin-confirmed")
  })

  it("does not mark custom references as admin-confirmed", () => {
    const receipt = mapReceiptRow(
      {
        id: "rec-uuid-2",
        receipt_number: "REC-2026-002",
        payment_id: "pay-uuid-2",
        invoice_id: "inv-uuid-2",
        student_id: "student-user-2",
        amount: 100,
        currency: "USD",
        issued_at: "2026-10-16T12:00:00Z",
      },
      {
        paymentReference: "OFFICE-RECEIPT-9",
        paymentMethod: "zaad",
      },
    )
    expect(receipt?.adminConfirmed).toBe(false)
    expect(receipt?.transactionReference).toBe("OFFICE-RECEIPT-9")
  })

  it("print view helpers expose receipt details for ADMIN-PAY rows", () => {
    const receipt = mapReceiptRow(
      {
        id: "rec-uuid-3",
        receipt_number: "REC-2026-003",
        payment_id: "pay-3",
        invoice_id: "inv-3",
        student_id: "stu-3",
        amount: 25.5,
        currency: "USD",
        issued_at: "2026-10-01T00:00:00Z",
      },
      {
        studentName: "Test Student",
        studentNumber: "PPC-2026-001",
        invoiceNumber: "INV-2026-001",
        paymentReference: "ADMIN-PAY-2026-099",
        paymentMethod: "evc_plus",
      },
    )
    expect(receipt?.receiptNumber).toBe("REC-2026-003")
    expect(receipt?.invoiceNumber).toBe("INV-2026-001")
    expect(receipt?.method).toBe("EVC Plus")
    expect(receipt?.amount).toBe(25.5)
    expect(receipt?.adminConfirmed).toBe(true)
  })
})

describe("receipts migration SQL", () => {
  const sql = readFileSync(MIGRATION, "utf8")
  const body = sqlBody(sql)

  it("defines issue_receipt_for_settled_payment with settled successful checks", () => {
    expect(sql).toMatch(/issue_receipt_for_settled_payment/)
    expect(sql).toMatch(/security definer/i)
    expect(sql).toMatch(/settled_at is null/i)
    expect(sql).toMatch(/status is distinct from 'successful'/i)
    expect(sql).toMatch(/REC-/)
    expect(sql).toMatch(/pg_advisory_xact_lock/)
    expect(body).not.toMatch(/insert into public\.payment_transactions/i)
  })

  it("extends settle_successful_payment to issue receipt atomically", () => {
    expect(sql).toMatch(
      /create or replace function public\.settle_successful_payment/i,
    )
    expect(sql).toMatch(
      /perform public\.issue_receipt_for_settled_payment\(p_payment_id\)/i,
    )
    expect(sql).toMatch(/amount_paid/)
    expect(sql).toMatch(/settled_at = now\(\)/)
  })

  it("revokes direct client execute on issue helper; grants service_role only", () => {
    expect(body).toMatch(
      /revoke all on function public\.issue_receipt_for_settled_payment\(uuid\) from public/i,
    )
    expect(body).toMatch(
      /revoke all on function public\.issue_receipt_for_settled_payment\(uuid\) from anon/i,
    )
    expect(body).toMatch(
      /revoke all on function public\.issue_receipt_for_settled_payment\(uuid\) from authenticated/i,
    )
    expect(body).toMatch(
      /grant execute on function public\.issue_receipt_for_settled_payment\(uuid\) to service_role/i,
    )
    expect(body).toMatch(
      /revoke all on function public\.settle_successful_payment\(uuid\) from authenticated/i,
    )
    expect(body).toMatch(
      /grant execute on function public\.settle_successful_payment\(uuid\) to service_role/i,
    )
  })

  it("adds SELECT-only RLS for admin and own-student; denies anon writes", () => {
    expect(sql).toMatch(/receipts_admin_select/)
    expect(sql).toMatch(/receipts_student_select/)
    expect(sql).toMatch(/is_admin\(\)/)
    expect(sql).toMatch(/student_id = auth\.uid\(\)/)
    expect(sql).toMatch(/grant select on table public\.receipts to authenticated/)
    expect(body).not.toMatch(/grant insert on table public\.receipts/i)
    expect(body).not.toMatch(/grant update on table public\.receipts/i)
    expect(body).not.toMatch(/grant delete on table public\.receipts/i)
    expect(body).toMatch(/revoke all on table public\.receipts from anon/i)
    expect(body).not.toMatch(
      /create policy receipts_.*insert/i,
    )
  })

  it("handles duplicate payment_id via unique_violation without inventing provider ids", () => {
    expect(sql).toMatch(/unique_violation/)
    expect(sql).toMatch(/where payment_id = p_payment_id/)
    expect(body).not.toMatch(/DEMO-TXN/i)
    expect(body).not.toMatch(/provider_transaction/i)
  })

  it("documents rejection of unsettled payments and partial-payment amount copy", () => {
    expect(sql).toMatch(/Receipt requires payment % to be settled/)
    expect(sql).toMatch(/v_payment\.amount/)
    expect(sql).toMatch(/v_payment\.currency/)
  })
})
