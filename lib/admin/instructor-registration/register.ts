/**
 * Final admin registration for an instructor draft:
 * provision account (INS number) → extend profile → employment details → mark registered.
 *
 * Auth Admin + Postgres are not one transaction. Resume-safe like student registration:
 * the new account is linked to the draft immediately, and a retry skips provisioning.
 */

import type { SupabaseClient } from "@supabase/supabase-js"

import { loadInstructorFormOptions } from "@/lib/admin/instructor-registration/drafts"
import type { InstructorDocumentMeta, InstructorFormState } from "@/lib/admin/instructor-registration/types"
import { instructorFormToDb, validateInstructorStep } from "@/lib/admin/instructor-registration/validate"
import { normalizeEmail, normalizeName, normalizePhone } from "@/lib/admin/student-registration/validate"
import {
  getProvisioningWriteGate,
  mapAccountStatus,
  type AdminProvisionActionDeps,
} from "@/lib/provisioning/admin-actions"
import { authorizeAdminCaller } from "@/lib/provisioning/authorize"
import { provisionInstructor } from "@/lib/provisioning/service"
import { createPrivilegedClient } from "@/lib/supabase/admin"
import { createClient } from "@/lib/supabase/server"

export type RegisterInstructorResult =
  | { ok: true; userId: string; instructorNumber: string; admissionId: string; message: string }
  | { ok: false; code: string; message: string; field?: string }

type Row = Record<string, unknown>

function s(row: Row | null | undefined, key: string): string {
  const value = row?.[key]
  return typeof value === "string" ? value : ""
}

export async function runRegisterInstructor(
  input: { admissionId: string; form: InstructorFormState },
  deps: AdminProvisionActionDeps = {},
): Promise<RegisterInstructorResult> {
  if (deps.writesEnabled !== true) {
    if (deps.writesEnabled === false) {
      return { ok: false, code: "misconfigured", message: "Account provisioning writes are not enabled on this server." }
    }
    const writeGate = getProvisioningWriteGate(deps.env ?? process.env)
    if (!writeGate.ok) return { ok: false, code: "misconfigured", message: writeGate.message }
  }

  const authz = await authorizeAdminCaller(deps.loadSession, { section: "instructors", level: "manage" })
  if (!authz.ok) return { ok: false, code: "forbidden", message: authz.message }

  const options = await loadInstructorFormOptions()
  if (!options.ok) return { ok: false, code: "db_error", message: options.message }

  const supabase = await createClient()
  const { data: draft } = await supabase
    .from("instructor_admission_records")
    .select("id, status, instructor_user_id")
    .eq("id", input.admissionId)
    .maybeSingle()
  if (!draft) return { ok: false, code: "not_found", message: "Instructor draft not found." }
  if (s(draft as Row, "status") !== "draft") {
    return { ok: false, code: "conflict", message: "This instructor is already registered." }
  }

  const { data: docRows } = await supabase
    .from("instructor_admission_documents")
    .select("id, document_type, file_name, storage_path, mime_type, byte_size")
    .eq("admission_id", input.admissionId)
  const documents: InstructorDocumentMeta[] = ((docRows ?? []) as Row[]).map((row) => ({
    id: s(row, "id"),
    documentType: s(row, "document_type") as InstructorDocumentMeta["documentType"],
    fileName: s(row, "file_name"),
    storagePath: s(row, "storage_path"),
    mimeType: s(row, "mime_type"),
    byteSize: Number(row.byte_size ?? 0),
  }))

  const issues = validateInstructorStep("review", input.form, options.options, documents)
  if (issues.length > 0) {
    return { ok: false, code: "validation", message: issues[0].message, field: issues[0].field }
  }

  const email = normalizeEmail(input.form.email)
  let userId = s(draft as Row, "instructor_user_id")

  if (!userId) {
    const { data: existing } = await supabase.from("profiles").select("id").eq("email", email).maybeSingle()
    if (existing) {
      return { ok: false, code: "duplicate_email", message: "A user with this email already exists.", field: "email" }
    }
  }

  const payload = instructorFormToDb(input.form)
  const { error: saveError } = await supabase
    .from("instructor_admission_records")
    .update(payload)
    .eq("id", input.admissionId)
    .eq("status", "draft")
  if (saveError) {
    return { ok: false, code: "db_error", message: "Could not save the instructor details before registration." }
  }

  let admin: SupabaseClient
  try {
    admin = deps.createAdminClient?.() ?? createPrivilegedClient()
  } catch (error) {
    return {
      ok: false,
      code: "misconfigured",
      message: error instanceof Error ? error.message : "Privileged Supabase client is not configured.",
    }
  }

  let instructorNumber = ""
  if (!userId) {
    const fullName = [input.form.firstName, input.form.middleName, input.form.lastName]
      .map((part) => normalizeName(part))
      .filter(Boolean)
      .join(" ")
    const provision = await provisionInstructor(
      {
        email,
        fullName,
        temporaryPassword: input.form.temporaryPassword,
        phone: normalizePhone(input.form.phone) || undefined,
        dateOfBirth: input.form.dateOfBirth || undefined,
        city: input.form.city || undefined,
        country: input.form.country || "Somalia",
        specialization: input.form.specialization.trim() || undefined,
        bio: input.form.bio.trim() || undefined,
        status: mapAccountStatus(input.form.accountStatus) ?? "active",
      },
      { loadSession: deps.loadSession, createAdminClient: deps.createAdminClient },
    )
    if (!provision.ok) return { ok: false, code: provision.code, message: provision.message }
    userId = provision.userId
    instructorNumber = provision.instructorNumber ?? ""

    // Link right away so a retry resumes instead of creating a second account.
    const { error: linkError } = await supabase
      .from("instructor_admission_records")
      .update({ instructor_user_id: userId, temporary_password_set_at: new Date().toISOString() })
      .eq("id", input.admissionId)
      .eq("status", "draft")
    if (linkError) {
      return {
        ok: false,
        code: "link_failed",
        message: "The instructor account was created but could not be linked to the draft. Retry registration.",
      }
    }
  } else {
    const { data: ip } = await admin
      .from("instructor_profiles")
      .select("instructor_number")
      .eq("user_id", userId)
      .maybeSingle()
    instructorNumber = s(ip as Row | null, "instructor_number")
  }

  const { error: profileError } = await admin
    .from("profiles")
    .update({
      middle_name: payload.middle_name,
      gender: payload.gender,
      place_of_birth: payload.place_of_birth,
      nationality: payload.nationality,
      national_id: payload.national_id,
      marital_status: payload.marital_status,
      whatsapp_phone: payload.whatsapp_phone,
      state_region: payload.state_region,
      residential_address: payload.residential_address,
      must_change_password: true,
    })
    .eq("id", userId)
  if (profileError) {
    return { ok: false, code: "profile_failed", message: "Instructor account exists but profile details could not be saved. Retry registration." }
  }

  const { error: employmentError } = await admin
    .from("instructor_profiles")
    .update({
      specialization: payload.specialization,
      bio: payload.bio,
      academic_title: payload.academic_title,
      employment_type: payload.employment_type,
      faculty_id: payload.faculty_id,
      department_id: payload.department_id,
      employment_start_date: payload.employment_start_date,
      contract_end_date: payload.contract_end_date,
      highest_degree: payload.highest_degree,
    })
    .eq("user_id", userId)
  if (employmentError) {
    return { ok: false, code: "profile_failed", message: "Instructor account exists but employment details could not be saved. Retry registration." }
  }

  const { error: finalizeError } = await supabase
    .from("instructor_admission_records")
    .update({ status: "registered", instructor_user_id: userId, registered_at: new Date().toISOString() })
    .eq("id", input.admissionId)
    .eq("status", "draft")
  if (finalizeError) {
    return {
      ok: false,
      code: "finalize_failed",
      message: "The instructor account exists but the registration could not be completed. Check the required documents and retry.",
    }
  }

  return {
    ok: true,
    userId,
    instructorNumber,
    admissionId: input.admissionId,
    message: instructorNumber
      ? `Instructor registered successfully. Instructor ID ${instructorNumber}.`
      : "Instructor registered successfully.",
  }
}
