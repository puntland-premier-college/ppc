"use server"

import { runGrantDiscount, runRevokeDiscount, type DiscountResult } from "@/lib/admin/discounts"

export async function grantDiscount(formData: FormData): Promise<DiscountResult> {
  return runGrantDiscount(formData)
}

export async function revokeDiscount(formData: FormData): Promise<DiscountResult> {
  return runRevokeDiscount(formData)
}
