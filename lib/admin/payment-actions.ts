"use server"

/**
 * Admin Server Actions for payments.
 * Session client + authorizeAdminCaller only — never service_role.
 */

import {
  runRecordManualPayment,
  type PaymentMutationResult,
} from "@/lib/admin/payment-mutations"

export type { PaymentMutationResult }

export async function recordManualPayment(
  formData: FormData,
): Promise<PaymentMutationResult> {
  return runRecordManualPayment(formData)
}
