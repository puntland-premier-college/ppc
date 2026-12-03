/**
 * Server reads of college settings (session client; RLS lets every signed-in user
 * read settings and anonymous visitors read only "college"). Falls back to defaults
 * when a section was never saved or cannot be read, so pages never break.
 */

import { cache } from "react"

import {
  readCertificates,
  readCollege,
  readPayments,
  type CertificateSettings,
  type CollegeSettings,
  type PaymentSettings,
  type SettingsKey,
} from "@/lib/settings/schema"
import { createClient } from "@/lib/supabase/server"

export type SettingsMeta = { updatedAt: string | null; updatedByName: string | null }

const loadRows = cache(async (): Promise<Map<string, { value: unknown; updatedAt: string | null; updatedBy: string | null }>> => {
  const map = new Map<string, { value: unknown; updatedAt: string | null; updatedBy: string | null }>()
  try {
    const supabase = await createClient()
    const { data, error } = await supabase.from("app_settings").select("key, value, updated_at, updated_by")
    if (error || !data) return map
    for (const row of data as Array<Record<string, unknown>>) {
      map.set(String(row.key), {
        value: row.value,
        updatedAt: row.updated_at ? String(row.updated_at) : null,
        updatedBy: row.updated_by ? String(row.updated_by) : null,
      })
    }
  } catch {
    return map
  }
  return map
})

export async function getCollegeSettings(): Promise<CollegeSettings> {
  return readCollege((await loadRows()).get("college")?.value)
}

export async function getPaymentSettings(): Promise<PaymentSettings> {
  return readPayments((await loadRows()).get("payments")?.value)
}

export async function getCertificateSettings(): Promise<CertificateSettings> {
  return readCertificates((await loadRows()).get("certificates")?.value)
}

/** When a section was last saved and by whom (admin pages only; names need admin read on profiles). */
export async function getSettingsMeta(key: SettingsKey): Promise<SettingsMeta> {
  const row = (await loadRows()).get(key)
  if (!row?.updatedAt) return { updatedAt: null, updatedByName: null }
  let updatedByName: string | null = null
  if (row.updatedBy) {
    try {
      const supabase = await createClient()
      const { data } = await supabase.from("profiles").select("full_name").eq("id", row.updatedBy).maybeSingle()
      updatedByName = data?.full_name ? String(data.full_name) : null
    } catch {
      updatedByName = null
    }
  }
  return { updatedAt: row.updatedAt, updatedByName }
}

export type SettingsHistoryEntry = {
  id: string
  changedAt: string
  changedByName: string
  changes: string[]
}

/**
 * Recent changes of one settings section (admins only by RLS), newest first.
 * `describe` turns an old/new value pair into readable lines.
 */
export async function getSettingsHistory(
  key: SettingsKey,
  describe: (oldValue: unknown, newValue: unknown) => string[],
  limit = 15,
): Promise<SettingsHistoryEntry[]> {
  try {
    const supabase = await createClient()
    const { data, error } = await supabase
      .from("app_settings_history")
      .select("id, old_value, new_value, changed_at, changed_by")
      .eq("key", key)
      .order("changed_at", { ascending: false })
      .limit(limit)
    if (error || !data) return []
    const ids = [...new Set(data.map((r) => (r as Record<string, unknown>).changed_by).filter(Boolean).map(String))]
    const names = new Map<string, string>()
    if (ids.length) {
      const { data: people } = await supabase.from("profiles").select("id, full_name, email").in("id", ids)
      for (const p of (people ?? []) as Array<Record<string, unknown>>) {
        names.set(String(p.id), String(p.full_name || p.email || "Admin"))
      }
    }
    return (data as Array<Record<string, unknown>>).map((r) => ({
      id: String(r.id),
      changedAt: String(r.changed_at),
      changedByName: r.changed_by ? (names.get(String(r.changed_by)) ?? "Admin") : "Unknown",
      changes: describe(r.old_value, r.new_value),
    }))
  } catch {
    return []
  }
}
