"use server"

/**
 * Admin Server Actions for payments.
 * Session client + authorizeAdminCaller only — never service_role.
 */

import {
  runRecordManualPayment,
  runVoidPayment,
  type PaymentMutationResult,
} from "@/lib/admin/payment-mutations"

export type { PaymentMutationResult }

export async function recordManualPayment(
  formData: FormData,
): Promise<PaymentMutationResult> {
  return runRecordManualPayment(formData)
}

export async function voidPayment(formData: FormData): Promise<PaymentMutationResult> {
  return runVoidPayment(formData)
}
