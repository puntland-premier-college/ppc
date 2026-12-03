"use server"

import { revalidatePath } from "next/cache"

import {
  runCreateStaff,
  runDeleteRole,
  runRemoveStaff,
  runSaveRole,
  runSetStaffRole,
  type StaffResult,
} from "@/lib/admin/staff"

function done(result: StaffResult): StaffResult {
  if (result.ok) revalidatePath("/admin", "layout")
  return result
}

export async function createStaff(formData: FormData): Promise<StaffResult> {
  return done(await runCreateStaff(formData))
}
export async function setStaffRole(formData: FormData): Promise<StaffResult> {
  return done(await runSetStaffRole(formData))
}
export async function removeStaff(formData: FormData): Promise<StaffResult> {
  return done(await runRemoveStaff(formData))
}
export async function saveRole(formData: FormData): Promise<StaffResult> {
  return done(await runSaveRole(formData))
}
export async function deleteRole(formData: FormData): Promise<StaffResult> {
  return done(await runDeleteRole(formData))
}
