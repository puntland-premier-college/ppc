"use server"

/**
 * Admin Server Actions for invoices.
 * Session client + authorizeAdminCaller only — never service_role.
 */

import {
  runGenerateInvoices,
  runPreviewInvoiceGeneration,
  type InvoiceGenerateActionResult,
  type InvoicePreviewResult,
} from "@/lib/admin/invoice-generate"
import {
  runCreateInvoice,
  runSetInvoiceStatus,
  runUpdateInvoice,
  type InvoiceMutationResult,
} from "@/lib/admin/invoice-mutations"

export type { InvoiceMutationResult, InvoicePreviewResult, InvoiceGenerateActionResult }

export async function createInvoice(
  formData: FormData,
): Promise<InvoiceMutationResult> {
  return runCreateInvoice(formData)
}

export async function updateInvoice(
  formData: FormData,
): Promise<InvoiceMutationResult> {
  return runUpdateInvoice(formData)
}

export async function setInvoiceStatus(
  formData: FormData,
): Promise<InvoiceMutationResult> {
  return runSetInvoiceStatus(formData)
}

export async function previewInvoiceGeneration(
  formData: FormData,
): Promise<InvoicePreviewResult> {
  return runPreviewInvoiceGeneration(formData)
}

export async function generateInvoices(
  formData: FormData,
): Promise<InvoiceGenerateActionResult> {
  return runGenerateInvoices(formData)
}
