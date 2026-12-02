"use server"

import {
  deleteAccountPermanently,
  getDeleteBlockers,
  setAccountArchived,
  type AccountKind,
  type DeleteBlockersResult,
  type LifecycleResult,
} from "@/lib/admin/account-lifecycle"

function isKind(value: unknown): value is AccountKind {
  return value === "student" || value === "instructor"
}

export async function archiveAccount(kind: AccountKind, number: string): Promise<LifecycleResult> {
  if (!isKind(kind)) return { ok: false, message: "Unknown account type." }
  return setAccountArchived(kind, number, true)
}

export async function restoreAccount(kind: AccountKind, number: string): Promise<LifecycleResult> {
  if (!isKind(kind)) return { ok: false, message: "Unknown account type." }
  return setAccountArchived(kind, number, false)
}

export async function checkAccountDeleteBlockers(kind: AccountKind, number: string): Promise<DeleteBlockersResult> {
  if (!isKind(kind)) return { ok: false, message: "Unknown account type." }
  return getDeleteBlockers(kind, number)
}

export async function deleteAccount(kind: AccountKind, number: string, confirmation: string): Promise<LifecycleResult> {
  if (!isKind(kind)) return { ok: false, message: "Unknown account type." }
  return deleteAccountPermanently(kind, number, confirmation)
}
