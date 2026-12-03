"use server"

import { revalidatePath } from "next/cache"

import {
  runChangeMyPassword,
  runSaveSettings,
  runUpdateMyProfile,
  type SettingsResult,
} from "@/lib/settings/mutations"
import type { SettingsKey } from "@/lib/settings/schema"

export async function saveSettings(key: SettingsKey, payloadJson: string): Promise<SettingsResult> {
  const result = await runSaveSettings(key, payloadJson)
  if (result.ok) revalidatePath("/", "layout")
  return result
}

export async function updateMyProfile(formData: FormData): Promise<SettingsResult> {
  const result = await runUpdateMyProfile(formData)
  if (result.ok) revalidatePath("/", "layout")
  return result
}

export async function changeMyPassword(formData: FormData): Promise<SettingsResult> {
  return runChangeMyPassword(formData)
}
