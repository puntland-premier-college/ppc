/**
 * Admin staff and roles (Settings → Staff / Roles).
 * Reads use the session client (admins only by RLS). Role/staff changes go through
 * Super-Admin-only RPCs. Creating a staff account needs the privileged client (Auth
 * user + profile), guarded by the same provisioning write gate as student/instructor
 * registration.
 */

import type { SupabaseClient } from "@supabase/supabase-js"

import { parsePermissions, type AdminPermissions } from "@/lib/admin/permissions"
import { getProvisioningWriteGate } from "@/lib/provisioning/admin-actions"
import { authorizeAdminCaller, type SessionLoader } from "@/lib/provisioning/authorize"
import { createPrivilegedClient } from "@/lib/supabase/admin"
import { createClient } from "@/lib/supabase/server"

export type StaffRole = {
  id: string
  key: string | null
  name: string
  description: string | null
  isSystem: boolean
  permissions: AdminPermissions
  staffCount: number
}

export type StaffMember = {
  userId: string
  fullName: string
  email: string
  phone: string | null
  status: string
  roleId: string | null
  roleName: string
  roleKey: string | null
  mustChangePassword: boolean
  createdAt: string | null
}

export type StaffResult = { ok: true; message: string; id?: string } | { ok: false; message: string }

type Deps = {
  loadSession?: SessionLoader
  createSessionClient?: () => Promise<SupabaseClient>
  createAdminClient?: () => SupabaseClient
  writeGate?: () => { ok: true } | { ok: false; message: string }
}

type Row = Record<string, unknown>
const s = (v: unknown) => (typeof v === "string" ? v : v == null ? "" : String(v))
const one = (v: unknown): Row | null => (Array.isArray(v) ? ((v[0] as Row) ?? null) : ((v as Row) ?? null))
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/
const PHONE = /^\+?[0-9 ()-]{6,20}$/

function rpcMessage(error: { code?: string; message?: string }, fallback: string): string {
  const msg = error.message ?? ""
  // Messages raised by our own RPCs are written for people.
  if (/^(Only|You|This|The|Role|A role|Ready-made|Unknown|Invalid|Permissions)/.test(msg)) return msg
  if (error.code === "42501") return "Only a Super Admin can do this."
  return fallback
}

/* ------------------------------- reads ------------------------------ */

export async function listStaffAndRoles(
  deps: Deps = {},
): Promise<{ ok: true; staff: StaffMember[]; roles: StaffRole[] } | { ok: false; message: string }> {
  const authz = await authorizeAdminCaller(deps.loadSession, { section: "users", level: "view" })
  if (!authz.ok) return { ok: false, message: authz.message }
  try {
    const supabase = await (deps.createSessionClient ?? createClient)()
    const [rolesRes, staffRes, adminsRes] = await Promise.all([
      supabase.from("admin_roles").select("id, key, name, description, is_system, permissions").order("is_system", { ascending: false }).order("name"),
      supabase.from("admin_staff").select("user_id, role_id, created_at"),
      supabase
        .from("user_roles")
        .select("user_id, profiles ( full_name, email, phone, status, must_change_password )")
        .eq("role", "admin"),
    ])
    if (rolesRes.error || staffRes.error || adminsRes.error) {
      return { ok: false, message: "Staff and roles could not be loaded." }
    }
    const staffByUser = new Map((staffRes.data ?? []).map((r) => [s((r as Row).user_id), r as Row]))
    const counts = new Map<string, number>()
    for (const r of staffRes.data ?? []) counts.set(s((r as Row).role_id), (counts.get(s((r as Row).role_id)) ?? 0) + 1)

    const roles: StaffRole[] = (rolesRes.data ?? []).map((raw) => {
      const r = raw as Row
      return {
        id: s(r.id),
        key: r.key ? s(r.key) : null,
        name: s(r.name),
        description: r.description ? s(r.description) : null,
        isSystem: r.is_system === true,
        permissions: parsePermissions(r.permissions),
        staffCount: counts.get(s(r.id)) ?? 0,
      }
    })
    // Super Admin first, then ready-made roles, then custom roles; each by name.
    roles.sort((x, y) => Number(y.key === "super_admin") - Number(x.key === "super_admin") || Number(y.isSystem) - Number(x.isSystem) || x.name.localeCompare(y.name))
    const roleById = new Map(roles.map((r) => [r.id, r]))

    const staff: StaffMember[] = (adminsRes.data ?? [])
      .map((raw) => {
        const r = raw as Row
        const p = one(r.profiles)
        const link = staffByUser.get(s(r.user_id))
        const role = link ? roleById.get(s(link.role_id)) : undefined
        return {
          userId: s(r.user_id),
          fullName: s(p?.full_name) || s(p?.email) || "Admin user",
          email: s(p?.email),
          phone: p?.phone ? s(p.phone) : null,
          status: s(p?.status) || "active",
          roleId: role?.id ?? null,
          roleName: role?.name ?? "No role (no access)",
          roleKey: role?.key ?? null,
          mustChangePassword: p?.must_change_password === true,
          createdAt: link?.created_at ? s(link.created_at) : null,
        }
      })
      .sort((a, b) => a.fullName.localeCompare(b.fullName))
    return { ok: true, staff, roles }
  } catch {
    return { ok: false, message: "Staff and roles could not be loaded." }
  }
}

/* ------------------------------- roles ------------------------------ */

export async function runSaveRole(formData: FormData, deps: Deps = {}): Promise<StaffResult> {
  const authz = await authorizeAdminCaller(deps.loadSession, { section: "users", level: "manage" })
  if (!authz.ok) return { ok: false, message: authz.message }
  const roleId = s(formData.get("roleId")).trim()
  const name = s(formData.get("name")).trim()
  const description = s(formData.get("description")).trim()
  let permissions: unknown
  try {
    permissions = JSON.parse(s(formData.get("permissions")) || "{}")
  } catch {
    return { ok: false, message: "Permissions could not be read." }
  }
  if (roleId && !UUID.test(roleId)) return { ok: false, message: "Role not found." }
  if (name.length < 2 || name.length > 60) return { ok: false, message: "Role name must be 2–60 characters." }
  if (description.length > 200) return { ok: false, message: "Description must be 200 characters or fewer." }
  const perms = parsePermissions(permissions)
  if (perms.settings === "manage") {
    return { ok: false, message: "Only the Super Admin role can change college settings. Choose View or No access for College settings." }
  }
  if (perms.users === "manage") {
    return { ok: false, message: "Only the Super Admin role can manage staff and roles. Choose View or No access for Staff & roles." }
  }
  try {
    const supabase = await (deps.createSessionClient ?? createClient)()
    const { data, error } = await supabase.rpc("admin_save_role", {
      p_role_id: roleId || null,
      p_name: name,
      p_description: description || null,
      p_permissions: perms,
    })
    if (error) return { ok: false, message: rpcMessage(error, "The role could not be saved.") }
    return { ok: true, message: roleId ? `Role “${name}” saved.` : `Role “${name}” created.`, id: s(data) }
  } catch {
    return { ok: false, message: "The role could not be saved." }
  }
}

export async function runDeleteRole(formData: FormData, deps: Deps = {}): Promise<StaffResult> {
  const authz = await authorizeAdminCaller(deps.loadSession, { section: "users", level: "manage" })
  if (!authz.ok) return { ok: false, message: authz.message }
  const roleId = s(formData.get("roleId")).trim()
  if (!UUID.test(roleId)) return { ok: false, message: "Role not found." }
  try {
    const supabase = await (deps.createSessionClient ?? createClient)()
    const { error } = await supabase.rpc("admin_delete_role", { p_role_id: roleId })
    if (error) return { ok: false, message: rpcMessage(error, "The role could not be deleted.") }
    return { ok: true, message: "Role deleted." }
  } catch {
    return { ok: false, message: "The role could not be deleted." }
  }
}

/* ------------------------------- staff ------------------------------ */

export async function runSetStaffRole(formData: FormData, deps: Deps = {}): Promise<StaffResult> {
  const authz = await authorizeAdminCaller(deps.loadSession, { section: "users", level: "manage" })
  if (!authz.ok) return { ok: false, message: authz.message }
  const userId = s(formData.get("userId")).trim()
  const roleId = s(formData.get("roleId")).trim()
  if (!UUID.test(userId) || !UUID.test(roleId)) return { ok: false, message: "Choose a staff member and a role." }
  if (userId === authz.actor.userId) return { ok: false, message: "You cannot change your own role. Ask another Super Admin." }
  try {
    const supabase = await (deps.createSessionClient ?? createClient)()
    const { error } = await supabase.rpc("admin_set_staff_role", { p_user_id: userId, p_role_id: roleId })
    if (error) return { ok: false, message: rpcMessage(error, "The role could not be changed.") }
    return { ok: true, message: "Role changed. It applies the next time they open a page." }
  } catch {
    return { ok: false, message: "The role could not be changed." }
  }
}

export async function runRemoveStaff(formData: FormData, deps: Deps = {}): Promise<StaffResult> {
  const authz = await authorizeAdminCaller(deps.loadSession, { section: "users", level: "manage" })
  if (!authz.ok) return { ok: false, message: authz.message }
  const userId = s(formData.get("userId")).trim()
  if (!UUID.test(userId)) return { ok: false, message: "Staff member not found." }
  if (userId === authz.actor.userId) return { ok: false, message: "You cannot remove your own admin access." }
  try {
    const supabase = await (deps.createSessionClient ?? createClient)()
    const { error } = await supabase.rpc("admin_remove_staff", { p_user_id: userId })
    if (error) return { ok: false, message: rpcMessage(error, "Admin access could not be removed.") }
    return { ok: true, message: "Admin access removed. The person can no longer open the admin portal." }
  } catch {
    return { ok: false, message: "Admin access could not be removed." }
  }
}

export type CreateStaffInput = {
  fullName: string
  email: string
  phone: string
  roleId: string
  temporaryPassword: string
}

export function validateCreateStaff(input: CreateStaffInput): string | null {
  if (input.fullName.trim().length < 3) return "Enter the person’s full name."
  if (input.fullName.trim().length > 120) return "Name is too long."
  if (!EMAIL.test(input.email.trim())) return "Enter a valid email address."
  if (input.phone.trim() && !PHONE.test(input.phone.trim())) return "Enter a valid phone number, e.g. +252 90 7000000."
  if (!UUID.test(input.roleId)) return "Choose a role."
  if (input.temporaryPassword.length < 8) return "The temporary password must have at least 8 characters."
  if (!/[A-Za-z]/.test(input.temporaryPassword) || !/[0-9]/.test(input.temporaryPassword)) {
    return "Use both letters and numbers in the temporary password."
  }
  return null
}

export async function runCreateStaff(formData: FormData, deps: Deps = {}): Promise<StaffResult> {
  const authz = await authorizeAdminCaller(deps.loadSession, { section: "users", level: "manage" })
  if (!authz.ok) return { ok: false, message: authz.message }

  const input: CreateStaffInput = {
    fullName: s(formData.get("fullName")).trim(),
    email: s(formData.get("email")).trim().toLowerCase(),
    phone: s(formData.get("phone")).trim(),
    roleId: s(formData.get("roleId")).trim(),
    temporaryPassword: s(formData.get("temporaryPassword")),
  }
  const invalid = validateCreateStaff(input)
  if (invalid) return { ok: false, message: invalid }

  const gate = (deps.writeGate ?? getProvisioningWriteGate)()
  if (!gate.ok) return { ok: false, message: gate.message }

  // The role must exist; Super Admin may only be given by a Super Admin (users:manage ⇒ Super Admin).
  const session = await (deps.createSessionClient ?? createClient)()
  const { data: role, error: roleError } = await session.from("admin_roles").select("id, name").eq("id", input.roleId).maybeSingle()
  if (roleError || !role) return { ok: false, message: "Choose a role." }

  let admin: SupabaseClient
  try {
    admin = (deps.createAdminClient ?? createPrivilegedClient)()
  } catch {
    return { ok: false, message: "Account creation is not configured on this server." }
  }

  const created = await admin.auth.admin.createUser({
    email: input.email,
    password: input.temporaryPassword,
    email_confirm: true,
    user_metadata: { full_name: input.fullName },
  })
  if (created.error || !created.data.user?.id) {
    const msg = created.error?.message ?? ""
    return {
      ok: false,
      message: /already|exists|registered/i.test(msg) ? "An account with this email already exists." : "The account could not be created.",
    }
  }
  const userId = created.data.user.id

  const undo = async () => {
    // Deleting the Auth user cascades to profiles, user_roles and admin_staff.
    await admin.auth.admin.deleteUser(userId).catch(() => undefined)
  }

  const profile = await admin.from("profiles").upsert({
    id: userId,
    full_name: input.fullName,
    email: input.email,
    phone: input.phone || null,
    status: "active",
    must_change_password: true,
  })
  if (profile.error) {
    await undo()
    return { ok: false, message: "The account could not be created (profile)." }
  }
  const roleRow = await admin.from("user_roles").insert({ user_id: userId, role: "admin" })
  if (roleRow.error) {
    await undo()
    return { ok: false, message: "The account could not be created (admin access)." }
  }
  const staff = await admin
    .from("admin_staff")
    .insert({ user_id: userId, role_id: input.roleId, created_by: authz.actor.userId, updated_by: authz.actor.userId })
  if (staff.error) {
    await undo()
    return { ok: false, message: "The account could not be created (role)." }
  }

  return {
    ok: true,
    id: userId,
    message: `${input.fullName} was added as ${s((role as Row).name)}. Give them the temporary password; they must choose a new one at first sign-in.`,
  }
}
