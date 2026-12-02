"use server"

import { revalidatePath } from "next/cache"

import {
  runIssueCertificate,
  runRevokeCertificate,
  type IssueCertificateResult,
  type RevokeCertificateResult,
} from "@/lib/admin/certificate-mutations"

export async function issueCertificate(formData: FormData): Promise<IssueCertificateResult> {
  const result = await runIssueCertificate(formData)
  if (result.ok) revalidatePath("/admin/certificates")
  return result
}

export async function revokeCertificate(formData: FormData): Promise<RevokeCertificateResult> {
  const result = await runRevokeCertificate(formData)
  if (result.ok) revalidatePath("/admin/certificates")
  return result
}
