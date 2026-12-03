/**
 * Final admin registration: provision student → extend profile → enroll →
 * mark admission registered.
 *
 * Auth Admin + Postgres are NOT one transaction. This flow is resume-safe:
 * - Links student_user_id on the draft immediately after provision
 * - Skips re-provision when a draft already has student_user_id
 * - Reuses an existing matching enrollment when present
 *
 * Student ID allocation is unchanged (allocate_next_student_number).
 */

import type { SupabaseClient } from "@supabase/supabase-js"

import { enrollStudentInSemesterOfferings } from "@/lib/admin/course-enrollment-sync"
import { enrollmentMatchesAdmission } from "@/lib/admin/student-registration/integrity"
import { loadRegistrationFormOptions } from "@/lib/admin/student-registration/options"
import {
  formStateToDbPayload,
  normalizeEmail,
  normalizeName,
  normalizePhone,
  validateStep,
} from "@/lib/admin/student-registration/validate"
import type { AdmissionFormState } from "@/lib/admin/student-registration/types"
import {
  getProvisioningWriteGate,
  mapAccountStatus,
  type AdminProvisionActionDeps,
} from "@/lib/provisioning/admin-actions"
import { authorizeAdminCaller } from "@/lib/provisioning/authorize"
import { provisionStudent } from "@/lib/provisioning/service"
import { createClient } from "@/lib/supabase/server"
import { createPrivilegedClient } from "@/lib/supabase/admin"

export type RegisterStudentResult =
  | {
      ok: true
      userId: string
      studentNumber: string
      admissionId: string
      enrollmentId: string
      message: string
    }
  | {
      ok: false
      code: string
      message: string
      field?: string
      compensated?: boolean
    }

function buildFullName(form: AdmissionFormState): string {
  return [form.firstName, form.middleName, form.lastName]
    .map((p) => normalizeName(p))
    .filter(Boolean)
    .join(" ")
}

async function resolvePrivilegedClient(
  deps: AdminProvisionActionDeps,
): Promise<
  { ok: true; admin: SupabaseClient } | { ok: false; message: string }
> {
  try {
    return {
      ok: true,
      admin: deps.createAdminClient?.() ?? createPrivilegedClient(),
    }
  } catch (error) {
    return {
      ok: false,
      message:
        error instanceof Error
          ? error.message
          : "Privileged Supabase client is not configured.",
    }
  }
}

export async function runRegisterStudentAdmission(
  input: {
    admissionId: string
    form: AdmissionFormState
  },
  deps: AdminProvisionActionDeps = {},
): Promise<RegisterStudentResult> {
  const env = deps.env ?? process.env
  if (deps.writesEnabled !== true) {
    if (deps.writesEnabled === false) {
      return {
        ok: false,
        code: "misconfigured",
        message: "Account provisioning writes are not enabled on this server.",
      }
    }
    const gate = getProvisioningWriteGate(env)
    if (!gate.ok) {
      return { ok: false, code: "misconfigured", message: gate.message }
    }
  }

  const authz = await authorizeAdminCaller(deps.loadSession, { section: "students", level: "manage" })
  if (!authz.ok) {
    return { ok: false, code: "forbidden", message: authz.message }
  }

  const optionsResult = await loadRegistrationFormOptions()
  if (!optionsResult.ok) {
    return { ok: false, code: "db_error", message: optionsResult.message }
  }

  const supabase = await createClient()

  const { data: draft, error: draftError } = await supabase
    .from("admission_records")
    .select("id, status, student_user_id, enrollment_id, email")
    .eq("id", input.admissionId)
    .maybeSingle()

  if (draftError || !draft) {
    return { ok: false, code: "not_found", message: "Admission draft not found." }
  }
  if (String((draft as { status?: string }).status) !== "draft") {
    return {
      ok: false,
      code: "conflict",
      message: "This admission is no longer a draft.",
    }
  }

  const { data: docs } = await supabase
    .from("admission_documents")
    .select("id, document_type, file_name, storage_path, mime_type, byte_size")
    .eq("admission_id", input.admissionId)

  const documents = (docs ?? []).map((row) => ({
    id: String((row as { id?: string }).id ?? ""),
    documentType: String(
      (row as { document_type?: string }).document_type ?? "",
    ) as import("@/lib/admin/student-registration/types").AdmissionDocumentType,
    fileName: String((row as { file_name?: string }).file_name ?? ""),
    storagePath: String((row as { storage_path?: string }).storage_path ?? ""),
    mimeType: String((row as { mime_type?: string }).mime_type ?? ""),
    byteSize: Number((row as { byte_size?: number }).byte_size ?? 0),
  }))

  const issues = validateStep(
    "review",
    input.form,
    optionsResult.options,
    documents,
  )
  if (issues.length > 0) {
    return {
      ok: false,
      code: "validation",
      message: issues[0].message,
      field: issues[0].field,
    }
  }

  const email = normalizeEmail(input.form.email)
  const existingStudentUserId = String(
    (draft as { student_user_id?: string | null }).student_user_id ?? "",
  ).trim()

  // Duplicate email check only when we still need to provision.
  if (!existingStudentUserId) {
    const { data: existingProfile } = await supabase
      .from("profiles")
      .select("id")
      .eq("email", email)
      .maybeSingle()
    if (existingProfile) {
      return {
        ok: false,
        code: "duplicate_email",
        message: "A user with this email already exists.",
        field: "email",
      }
    }
  }

  const payload = formStateToDbPayload(input.form)
  const { error: saveError } = await supabase
    .from("admission_records")
    .update(payload)
    .eq("id", input.admissionId)
    .eq("status", "draft")
  if (saveError) {
    return {
      ok: false,
      code: "db_error",
      message:
        "Could not save admission details before registration. Check Faculty → Department → Program selection.",
    }
  }

  const privileged = await resolvePrivilegedClient(deps)
  if (!privileged.ok) {
    return { ok: false, code: "misconfigured", message: privileged.message }
  }
  const admin = privileged.admin

  let userId = existingStudentUserId
  let studentNumber = ""

  if (!userId) {
    const status = mapAccountStatus(input.form.accountStatus) ?? "active"
    const provision = await provisionStudent(
      {
        email,
        fullName: buildFullName(input.form),
        temporaryPassword: input.form.temporaryPassword,
        phone: normalizePhone(input.form.phone) || undefined,
        dateOfBirth: input.form.dateOfBirth || undefined,
        city: input.form.city || undefined,
        country: input.form.country || "Somalia",
        admissionDate: input.form.admissionDate || undefined,
        status,
      },
      {
        loadSession: deps.loadSession,
        createAdminClient: deps.createAdminClient,
      },
    )

    if (!provision.ok) {
      return {
        ok: false,
        code: provision.code,
        message: provision.message,
        compensated: provision.compensated,
      }
    }

    userId = provision.userId
    studentNumber = provision.studentNumber ?? ""

    // Link student onto draft immediately so retries can resume without
    // creating another Auth user. Status remains draft until finalize.
    const { error: linkError } = await supabase
      .from("admission_records")
      .update({
        student_user_id: userId,
        temporary_password_set_at: new Date().toISOString(),
      })
      .eq("id", input.admissionId)
      .eq("status", "draft")

    if (linkError) {
      return {
        ok: false,
        code: "link_failed",
        message:
          "Student account was created but could not be linked to the admission draft. Retry registration or contact an operator.",
        compensated: false,
      }
    }
  } else {
    const { data: sp } = await admin
      .from("student_profiles")
      .select("student_number")
      .eq("user_id", userId)
      .maybeSingle()
    studentNumber = String(
      (sp as { student_number?: string } | null)?.student_number ?? "",
    )
  }

  // Extend profile with admission fields + force password change (privileged).
  const { error: profileExtError } = await admin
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

  if (profileExtError) {
    return {
      ok: false,
      code: "profile_failed",
      message:
        "Student account exists but extended profile fields could not be saved. Retry registration.",
      compensated: false,
    }
  }

  // Reuse matching enrollment if a prior attempt created one.
  let enrollmentId = String(
    (draft as { enrollment_id?: string | null }).enrollment_id ?? "",
  ).trim()

  if (!enrollmentId) {
    const { data: existingEnrollment } = await supabase
      .from("enrollments")
      .select("id")
      .eq("student_id", userId)
      .eq("program_id", input.form.programId)
      .eq("academic_year_id", input.form.academicYearId)
      .eq("semester_id", input.form.semesterId)
      .maybeSingle()

    if (existingEnrollment?.id) {
      enrollmentId = String(existingEnrollment.id)
    } else {
      const { data: enrollment, error: enrollmentError } = await supabase
        .from("enrollments")
        .insert({
          student_id: userId,
          program_id: input.form.programId,
          academic_year_id: input.form.academicYearId,
          semester_id: input.form.semesterId,
          status: "active",
          enrollment_date: input.form.admissionDate,
          completed_at: null,
        })
        .select("id")
        .maybeSingle()

      if (enrollmentError || !enrollment?.id) {
        return {
          ok: false,
          code: "enrollment_failed",
          message:
            "Student account exists but enrollment failed. Retry registration or complete enrollment from Admin → Enrollments.",
          compensated: false,
        }
      }
      enrollmentId = String(enrollment.id)
    }

    await supabase
      .from("admission_records")
      .update({ enrollment_id: enrollmentId })
      .eq("id", input.admissionId)
      .eq("status", "draft")
  }

  // Verify enrollment ownership/placement before finalizing (DB trigger also enforces).
  const { data: enrollmentRow, error: enrollmentLookupError } = await supabase
    .from("enrollments")
    .select("id, student_id, program_id, academic_year_id, semester_id")
    .eq("id", enrollmentId)
    .maybeSingle()

  if (enrollmentLookupError || !enrollmentRow) {
    return {
      ok: false,
      code: "enrollment_failed",
      message: "Linked enrollment could not be verified.",
      compensated: false,
    }
  }

  const match = enrollmentMatchesAdmission(
    {
      studentUserId: userId,
      enrollmentId,
      programId: input.form.programId,
      academicYearId: input.form.academicYearId,
      semesterId: input.form.semesterId,
      status: "registered",
    },
    {
      id: String((enrollmentRow as { id?: string }).id ?? ""),
      studentId: String((enrollmentRow as { student_id?: string }).student_id ?? ""),
      programId: String(
        (enrollmentRow as { program_id?: string }).program_id ?? "",
      ),
      academicYearId:
        (enrollmentRow as { academic_year_id?: string | null }).academic_year_id ??
        null,
      semesterId:
        (enrollmentRow as { semester_id?: string | null }).semester_id ?? null,
    },
  )
  if (!match.ok) {
    return {
      ok: false,
      code: "enrollment_mismatch",
      message: match.message,
      compensated: false,
    }
  }

  await enrollStudentInSemesterOfferings(supabase, {
    enrollmentId,
    status: "active",
    programId: input.form.programId,
    semesterId: input.form.semesterId,
  })

  const { error: finalizeError } = await supabase
    .from("admission_records")
    .update({
      status: "registered",
      student_user_id: userId,
      enrollment_id: enrollmentId,
      registered_at: new Date().toISOString(),
      temporary_password_set_at: new Date().toISOString(),
    })
    .eq("id", input.admissionId)
    .eq("status", "draft")

  if (finalizeError) {
    return {
      ok: false,
      code: "finalize_failed",
      message:
        "Student and enrollment exist but the admission could not be marked registered. Verify required documents and retry.",
      compensated: false,
    }
  }

  return {
    ok: true,
    userId,
    studentNumber,
    admissionId: input.admissionId,
    enrollmentId,
    message: studentNumber
      ? `Student registered successfully. Student ID ${studentNumber}.`
      : "Student registered successfully.",
  }
}
