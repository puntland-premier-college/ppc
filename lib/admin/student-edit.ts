/**
 * Edit Student — load the current details and save changes.
 * Personal + contact details live on profiles; guardian, emergency contact and
 * previous education live on the registered admission record (when there is one).
 * Validation reuses the registration wizard's rules so both forms agree.
 */

import type { SupabaseClient } from "@supabase/supabase-js"

import {
  formStateToDbPayload,
  rowToFormState,
  validateStep,
} from "@/lib/admin/student-registration/validate"
import type { AdmissionFormState } from "@/lib/admin/student-registration/types"
import { authorizeAdminCaller } from "@/lib/provisioning/authorize"
import type { SessionLoader } from "@/lib/provisioning/authorize"
import { createClient } from "@/lib/supabase/server"

/** Fields the edit form shows and saves. */
export const EDIT_FIELDS = [
  "firstName",
  "middleName",
  "lastName",
  "gender",
  "dateOfBirth",
  "placeOfBirth",
  "nationality",
  "nationalId",
  "maritalStatus",
  "phone",
  "whatsappPhone",
  "country",
  "stateRegion",
  "city",
  "residentialAddress",
  "selfResponsible",
  "guardianFullName",
  "guardianRelationship",
  "guardianPhone",
  "guardianAltPhone",
  "guardianEmail",
  "guardianOccupation",
  "guardianAddress",
  "emergencyFullName",
  "emergencyRelationship",
  "emergencyPhone",
  "emergencyAltPhone",
  "emergencyAddress",
  "highestEducationLevel",
  "previousSchool",
  "previousSchoolCountry",
  "previousSchoolCity",
  "qualificationObtained",
  "graduationYear",
  "transferPreviousInstitution",
  "transferPreviousProgram",
  "transferPreviousStudentId",
  "transferNotes",
] as const satisfies ReadonlyArray<keyof AdmissionFormState>

export type EditField = (typeof EDIT_FIELDS)[number]
export type StudentEditValues = Pick<AdmissionFormState, EditField>

export type StudentEditData = {
  studentNumber: string
  email: string
  /** False for students added before the registration form (no admission record). */
  hasAdmissionRecord: boolean
  isTransfer: boolean
  values: StudentEditValues
}

export type StudentEditLoad =
  | { ok: true; data: StudentEditData }
  | { ok: false; notFound: true }
  | { ok: false; message: string }

export type StudentEditResult =
  | { ok: true; message: string }
  | { ok: false; message: string; fieldErrors?: Partial<Record<EditField, string>> }

type Row = Record<string, unknown>
const str = (row: Row | null | undefined, key: string) =>
  row && typeof row[key] === "string" ? (row[key] as string) : ""

const EMPTY: StudentEditValues = {
  firstName: "",
  middleName: "",
  lastName: "",
  gender: "",
  dateOfBirth: "",
  placeOfBirth: "",
  nationality: "",
  nationalId: "",
  maritalStatus: "",
  phone: "",
  whatsappPhone: "",
  country: "Somalia",
  stateRegion: "",
  city: "",
  residentialAddress: "",
  selfResponsible: false,
  guardianFullName: "",
  guardianRelationship: "",
  guardianPhone: "",
  guardianAltPhone: "",
  guardianEmail: "",
  guardianOccupation: "",
  guardianAddress: "",
  emergencyFullName: "",
  emergencyRelationship: "",
  emergencyPhone: "",
  emergencyAltPhone: "",
  emergencyAddress: "",
  highestEducationLevel: "",
  previousSchool: "",
  previousSchoolCountry: "",
  previousSchoolCity: "",
  qualificationObtained: "",
  graduationYear: "",
  transferPreviousInstitution: "",
  transferPreviousProgram: "",
  transferPreviousStudentId: "",
  transferNotes: "",
}

function pickEditValues(source: Partial<AdmissionFormState>): StudentEditValues {
  const out = { ...EMPTY } as Record<EditField, unknown>
  for (const key of EDIT_FIELDS) {
    if (source[key] !== undefined) out[key] = source[key]
  }
  return out as StudentEditValues
}

/** Split "First Middle Last" for students without an admission record. */
export function splitFullName(full: string): { first: string; middle: string; last: string } {
  const parts = full.trim().split(/\s+/).filter(Boolean)
  if (parts.length <= 1) return { first: parts[0] ?? "", middle: "", last: "" }
  if (parts.length === 2) return { first: parts[0], middle: "", last: parts[1] }
  return { first: parts[0], middle: parts.slice(1, -1).join(" "), last: parts[parts.length - 1] }
}

async function loadRows(supabase: SupabaseClient, studentNumber: string) {
  const { data: sp, error } = await supabase
    .from("student_profiles")
    .select("user_id, student_number, profiles ( * )")
    .eq("student_number", studentNumber)
    .maybeSingle()
  if (error) return { error: true as const }
  if (!sp) return { notFound: true as const }
  const profile = (Array.isArray(sp.profiles) ? sp.profiles[0] : sp.profiles) as Row | null
  const { data: records } = await supabase
    .from("admission_records")
    .select("*")
    .eq("student_user_id", sp.user_id)
    .eq("status", "registered")
    .order("registered_at", { ascending: false })
    .limit(1)
  const record = ((records ?? [])[0] as Row | undefined) ?? null
  return { userId: String(sp.user_id), profile, record }
}

export async function loadStudentForEdit(
  rawNumber: string,
  deps: { loadSession?: SessionLoader; createSessionClient?: () => Promise<SupabaseClient> } = {},
): Promise<StudentEditLoad> {
  const authz = await authorizeAdminCaller(deps.loadSession, { section: "students", level: "manage" })
  if (!authz.ok) return { ok: false, message: authz.message }
  const studentNumber = rawNumber.trim().toUpperCase()
  const supabase = await (deps.createSessionClient ?? createClient)()
  const rows = await loadRows(supabase, studentNumber)
  if ("error" in rows) return { ok: false, message: "Student could not be loaded." }
  if ("notFound" in rows) return { ok: false, notFound: true }

  const { profile, record } = rows
  let values: StudentEditValues
  if (record) {
    values = pickEditValues(rowToFormState(record))
  } else {
    const names = splitFullName(str(profile, "full_name"))
    values = {
      ...EMPTY,
      firstName: names.first,
      middleName: str(profile, "middle_name") || names.middle,
      lastName: names.last,
    }
  }
  // Live profile values win where both exist (older edits only updated the profile).
  const live: Partial<Record<EditField, string>> = {
    gender: str(profile, "gender"),
    dateOfBirth: str(profile, "date_of_birth"),
    placeOfBirth: str(profile, "place_of_birth"),
    nationality: str(profile, "nationality"),
    nationalId: str(profile, "national_id"),
    maritalStatus: str(profile, "marital_status"),
    phone: str(profile, "phone"),
    whatsappPhone: str(profile, "whatsapp_phone"),
    country: str(profile, "country"),
    stateRegion: str(profile, "state_region"),
    city: str(profile, "city"),
    residentialAddress: str(profile, "residential_address"),
  }
  const merged = { ...values } as Record<EditField, unknown>
  for (const [k, v] of Object.entries(live)) if (v) merged[k as EditField] = v

  return {
    ok: true,
    data: {
      studentNumber,
      email: str(profile, "email") || str(record, "email"),
      hasAdmissionRecord: Boolean(record),
      isTransfer: str(record, "admission_type") === "transfer",
      values: merged as StudentEditValues,
    },
  }
}

function readForm(formData: FormData): StudentEditValues {
  const values = { ...EMPTY } as Record<EditField, unknown>
  for (const key of EDIT_FIELDS) {
    if (key === "selfResponsible") {
      values[key] = formData.get(key) === "on" || formData.get(key) === "true"
      continue
    }
    const v = formData.get(key)
    values[key] = typeof v === "string" ? v : ""
  }
  return values as StudentEditValues
}

export async function runUpdateStudentDetails(
  formData: FormData,
  deps: { loadSession?: SessionLoader; createSessionClient?: () => Promise<SupabaseClient> } = {},
): Promise<StudentEditResult> {
  const authz = await authorizeAdminCaller(deps.loadSession, { section: "students", level: "manage" })
  if (!authz.ok) return { ok: false, message: authz.message }

  const studentNumber = String(formData.get("studentNumber") ?? "").trim().toUpperCase()
  if (!/^PPC-\d{4}-\d{3,}$/.test(studentNumber)) {
    return { ok: false, message: "A valid student ID is required." }
  }

  const supabase = await (deps.createSessionClient ?? createClient)()
  const rows = await loadRows(supabase, studentNumber)
  if ("error" in rows) return { ok: false, message: "Student could not be loaded." }
  if ("notFound" in rows) return { ok: false, message: "Student was not found." }

  const submitted = readForm(formData)
  const existing = rows.record ? rowToFormState(rows.record) : {}
  const form = {
    ...existing,
    ...submitted,
    email: str(rows.profile, "email") || str(rows.record, "email"),
    admissionType: rows.record ? existing.admissionType ?? "new" : "new",
  } as AdmissionFormState

  // Students with a full registration record must keep it complete; older students
  // only need the basics.
  const steps = rows.record
    ? (["personal", "contact", "guardian", "emergency", "education"] as const)
    : (["personal"] as const)
  const fieldErrors: Partial<Record<EditField, string>> = {}
  for (const step of steps) {
    for (const issue of validateStep(step, form)) {
      const field = issue.field as EditField
      if ((EDIT_FIELDS as readonly string[]).includes(field) && !fieldErrors[field]) {
        fieldErrors[field] = issue.message
      }
    }
  }
  if (!rows.record && submitted.phone && !/^[+0-9][0-9\s()-]{6,24}$/.test(submitted.phone.trim())) {
    fieldErrors.phone = "Enter a valid phone number."
  }
  if (Object.keys(fieldErrors).length) {
    return { ok: false, message: "Please fix the highlighted fields.", fieldErrors }
  }

  const payload = formStateToDbPayload(form)
  const { data, error } = await supabase.rpc("admin_update_student_details", {
    p_student_number: studentNumber,
    p_details: payload,
  })
  if (error) {
    if (error.code === "42501") return { ok: false, message: "You do not have permission to edit students." }
    return { ok: false, message: "Changes could not be saved. Please check the details and try again." }
  }
  if (!data) return { ok: false, message: "Student was not found." }
  return { ok: true, message: "Student details saved." }
}
