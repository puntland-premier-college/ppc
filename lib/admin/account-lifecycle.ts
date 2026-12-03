/**
 * Archive / restore / permanently delete student and instructor accounts.
 *
 * Archive is the normal "remove": the account is locked out (has_role ignores
 * suspended/archived accounts) and hidden from default lists, but every record
 * is kept and it can be restored.
 *
 * Permanent delete is for accounts created by mistake only. The database
 * refuses it while any academic, financial, or teaching record exists, and the
 * admin must type the account ID to confirm.
 */

import type { SupabaseClient } from "@supabase/supabase-js"

import {
  getProvisioningWriteGate,
  type AdminProvisionActionDeps,
} from "@/lib/provisioning/admin-actions"
import { authorizeAdminCaller } from "@/lib/provisioning/authorize"
import { createPrivilegedClient } from "@/lib/supabase/admin"
import { createClient } from "@/lib/supabase/server"

export type AccountKind = "student" | "instructor"

export type LifecycleResult = { ok: true; message: string } | { ok: false; message: string }

export type DeleteBlockersResult =
  | { ok: true; blockers: { item: string; total: number }[] }
  | { ok: false; message: string }

type Deps = AdminProvisionActionDeps & {
  createSessionClient?: () => Promise<SupabaseClient>
}

const BUCKETS = new Set(["admission-documents", "instructor-documents"])

function cleanDbError(message: string | undefined, fallback: string): string {
  if (!message) return fallback
  // Raised messages from our functions are written for admins; pass them through.
  if (/archive|delete|confirmation|account|records that must be kept|admin/i.test(message)) {
    return message.charAt(0).toUpperCase() + message.slice(1).replace(/\.?$/, ".")
  }
  return fallback
}

async function resolveUserId(
  supabase: SupabaseClient,
  kind: AccountKind,
  number: string,
): Promise<string | null> {
  const table = kind === "student" ? "student_profiles" : "instructor_profiles"
  const column = kind === "student" ? "student_number" : "instructor_number"
  const { data } = await supabase
    .from(table)
    .select("user_id")
    .eq(column, number.trim().toUpperCase())
    .maybeSingle()
  const id = (data as { user_id?: unknown } | null)?.user_id
  return typeof id === "string" ? id : null
}

async function sessionFor(deps: Deps, kind: AccountKind): Promise<
  { ok: true; supabase: SupabaseClient } | { ok: false; message: string }
> {
  const authz = await authorizeAdminCaller(deps.loadSession, {
    section: kind === "student" ? "students" : "instructors",
    level: "manage",
  })
  if (!authz.ok) return { ok: false, message: authz.message }
  return { ok: true, supabase: await (deps.createSessionClient ?? createClient)() }
}

export async function setAccountArchived(
  kind: AccountKind,
  number: string,
  archived: boolean,
  deps: Deps = {},
): Promise<LifecycleResult> {
  const session = await sessionFor(deps, kind)
  if (!session.ok) return session
  const userId = await resolveUserId(session.supabase, kind, number)
  if (!userId) return { ok: false, message: "Account not found." }

  const { error } = await session.supabase.rpc("admin_set_account_archived", {
    p_user_id: userId,
    p_archived: archived,
  })
  if (error) {
    return { ok: false, message: cleanDbError(error.message, "The account status could not be changed.") }
  }
  const who = kind === "student" ? "Student" : "Instructor"
  return {
    ok: true,
    message: archived
      ? `${who} ${number} archived. They can no longer sign in; all records are kept.`
      : `${who} ${number} restored and active again.`,
  }
}

export async function getDeleteBlockers(
  kind: AccountKind,
  number: string,
  deps: Deps = {},
): Promise<DeleteBlockersResult> {
  const session = await sessionFor(deps, kind)
  if (!session.ok) return session
  const userId = await resolveUserId(session.supabase, kind, number)
  if (!userId) return { ok: false, message: "Account not found." }
  const { data, error } = await session.supabase.rpc("admin_account_delete_blockers", { p_user_id: userId })
  if (error) return { ok: false, message: "Could not check the account's records." }
  return {
    ok: true,
    blockers: ((data ?? []) as { item: string; total: number | string }[]).map((row) => ({
      item: row.item,
      total: Number(row.total),
    })),
  }
}

export async function deleteAccountPermanently(
  kind: AccountKind,
  number: string,
  confirmation: string,
  deps: Deps = {},
): Promise<LifecycleResult> {
  if (deps.writesEnabled !== true) {
    const gate = getProvisioningWriteGate(deps.env ?? process.env)
    if (!gate.ok) return { ok: false, message: gate.message }
  }
  if (confirmation.trim().toUpperCase() !== number.trim().toUpperCase()) {
    return { ok: false, message: "Type the exact account ID to confirm." }
  }

  const session = await sessionFor(deps, kind)
  if (!session.ok) return session
  const userId = await resolveUserId(session.supabase, kind, number)
  if (!userId) return { ok: false, message: "Account not found." }

  // Step 1 (database, admin session + RLS-checked function): refuses when records
  // must be kept, otherwise removes registration rows and returns document paths.
  const { data: paths, error } = await session.supabase.rpc("admin_purge_account_records", {
    p_user_id: userId,
    p_confirm_number: confirmation,
  })
  if (error) {
    return { ok: false, message: cleanDbError(error.message, "The account could not be deleted.") }
  }

  let admin: SupabaseClient
  try {
    admin = deps.createAdminClient?.() ?? createPrivilegedClient()
  } catch {
    return {
      ok: false,
      message: "Registration records were removed, but privileged access is not configured to finish deleting the account. Retry after fixing the server configuration.",
    }
  }

  // Step 2: files. Registered documents are protected by Storage RLS, so this needs service role.
  const byBucket = new Map<string, string[]>()
  for (const entry of (paths ?? []) as string[]) {
    const split = entry.indexOf(":")
    const bucket = entry.slice(0, split)
    if (split > 0 && BUCKETS.has(bucket)) {
      byBucket.set(bucket, [...(byBucket.get(bucket) ?? []), entry.slice(split + 1)])
    }
  }
  let fileWarning = false
  for (const [bucket, list] of byBucket) {
    const { error: storageError } = await admin.storage.from(bucket).remove(list)
    if (storageError) fileWarning = true
  }

  // Step 3: the Auth user. profiles, role rows and student/instructor profiles cascade.
  const { error: authError } = await admin.auth.admin.deleteUser(userId)
  if (authError) {
    return {
      ok: false,
      message: "Registration records were removed, but the login account could not be deleted. Retry the delete to finish.",
    }
  }

  const who = kind === "student" ? "Student" : "Instructor"
  return {
    ok: true,
    message: fileWarning
      ? `${who} ${number} deleted. Some uploaded files could not be removed from storage.`
      : `${who} ${number} and all registration data were permanently deleted.`,
  }
}
