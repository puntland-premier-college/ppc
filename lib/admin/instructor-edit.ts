/**
 * Edit Instructor — load the current details and save changes atomically.
 * Validation reuses the instructor registration wizard's rules.
 */

import type { SupabaseClient } from "@supabase/supabase-js"

import { loadInstructorFormOptions } from "@/lib/admin/instructor-registration/drafts"
import {
  emptyInstructorForm,
  type InstructorFormOptions,
  type InstructorFormState,
} from "@/lib/admin/instructor-registration/types"
import {
  dbToInstructorForm,
  instructorFormToDb,
  validateInstructorStep,
} from "@/lib/admin/instructor-registration/validate"
import { splitFullName } from "@/lib/admin/student-edit"
import { authorizeAdminCaller, type SessionLoader } from "@/lib/provisioning/authorize"
import { createClient } from "@/lib/supabase/server"

export const INSTRUCTOR_EDIT_FIELDS = [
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
  "emergencyFullName",
  "emergencyRelationship",
  "emergencyPhone",
  "emergencyAltPhone",
  "emergencyAddress",
  "highestDegree",
  "fieldOfStudy",
  "degreeInstitution",
  "degreeCountry",
  "degreeYear",
  "otherCertifications",
  "teachingLanguages",
  "yearsExperience",
  "previousEmployer",
  "previousPosition",
  "specialization",
  "bio",
  "facultyId",
  "departmentId",
  "academicTitle",
  "employmentType",
  "employmentStartDate",
  "contractEndDate",
] as const satisfies ReadonlyArray<keyof InstructorFormState>

export type InstructorEditField = (typeof INSTRUCTOR_EDIT_FIELDS)[number]
export type InstructorEditValues = Pick<InstructorFormState, InstructorEditField>

export type InstructorEditData = {
  instructorNumber: string
  email: string
  hasRegistrationRecord: boolean
  values: InstructorEditValues
  options: InstructorFormOptions
}

export type InstructorEditResult =
  | { ok: true; message: string }
  | { ok: false; message: string; fieldErrors?: Partial<Record<InstructorEditField, string>> }

type Row = Record<string, unknown>
type Deps = { loadSession?: SessionLoader; createSessionClient?: () => Promise<SupabaseClient> }
const str = (row: Row | null | undefined, key: string) =>
  row && row[key] != null ? String(row[key]) : ""

function pick(source: Partial<InstructorFormState>): InstructorEditValues {
  const base = emptyInstructorForm()
  const out = {} as Record<InstructorEditField, unknown>
  for (const key of INSTRUCTOR_EDIT_FIELDS) out[key] = source[key] !== undefined ? source[key] : base[key]
  return out as InstructorEditValues
}

async function loadRows(supabase: SupabaseClient, number: string) {
  const { data: ip, error } = await supabase
    .from("instructor_profiles")
    .select("*, profiles ( * )")
    .eq("instructor_number", number)
    .maybeSingle()
  if (error) return { error: true as const }
  if (!ip) return { notFound: true as const }
  const instructor = ip as Row
  const profile = (Array.isArray(instructor.profiles) ? instructor.profiles[0] : instructor.profiles) as Row | null
  const { data: records } = await supabase
    .from("instructor_admission_records")
    .select("*")
    .eq("instructor_user_id", instructor.user_id as string)
    .eq("status", "registered")
    .order("registered_at", { ascending: false })
    .limit(1)
  const record = ((records ?? [])[0] as Row | undefined) ?? null
  return { instructor, profile, record }
}

/** Current values: registration record first, then live profile / instructor_profiles. */
function currentValues(instructor: Row, profile: Row | null, record: Row | null): InstructorEditValues {
  let base: Partial<InstructorFormState>
  if (record) {
    base = dbToInstructorForm(record)
  } else {
    const names = splitFullName(str(profile, "full_name"))
    base = { firstName: names.first, middleName: str(profile, "middle_name") || names.middle, lastName: names.last }
  }
  const live: Partial<Record<InstructorEditField, string>> = {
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
    academicTitle: str(instructor, "academic_title"),
    employmentType: str(instructor, "employment_type"),
    facultyId: str(instructor, "faculty_id"),
    departmentId: str(instructor, "department_id"),
    employmentStartDate: str(instructor, "employment_start_date"),
    contractEndDate: str(instructor, "contract_end_date"),
    highestDegree: str(instructor, "highest_degree"),
    specialization: str(instructor, "specialization"),
    bio: str(instructor, "bio"),
  }
  const merged = { ...base } as Record<string, unknown>
  for (const [k, v] of Object.entries(live)) if (v) merged[k] = v
  const values = pick(merged as Partial<InstructorFormState>)
  if (!record) values.employmentStartDate = str(instructor, "employment_start_date")
  return values
}

export async function loadInstructorForEdit(rawNumber: string, deps: Deps = {}): Promise<
  { ok: true; data: InstructorEditData } | { ok: false; notFound: true } | { ok: false; message: string }
> {
  const authz = await authorizeAdminCaller(deps.loadSession, { section: "instructors", level: "manage" })
  if (!authz.ok) return { ok: false, message: authz.message }
  const number = rawNumber.trim().toUpperCase()
  const supabase = await (deps.createSessionClient ?? createClient)()
  const [rows, opts] = await Promise.all([loadRows(supabase, number), loadInstructorFormOptions()])
  if ("error" in rows) return { ok: false, message: "Instructor could not be loaded." }
  if ("notFound" in rows) return { ok: false, notFound: true }
  return {
    ok: true,
    data: {
      instructorNumber: number,
      email: str(rows.profile, "email") || str(rows.record, "email"),
      hasRegistrationRecord: Boolean(rows.record),
      values: currentValues(rows.instructor, rows.profile, rows.record),
      options: opts.ok ? opts.options : { faculties: [], departments: [] },
    },
  }
}

function readForm(formData: FormData): InstructorEditValues {
  const out = {} as Record<InstructorEditField, unknown>
  for (const key of INSTRUCTOR_EDIT_FIELDS) {
    if (key === "teachingLanguages") {
      out[key] = formData.getAll(key).filter((v): v is string => typeof v === "string" && v.length > 0)
      continue
    }
    const v = formData.get(key)
    out[key] = typeof v === "string" ? v : ""
  }
  return out as InstructorEditValues
}

export async function runUpdateInstructorDetails(formData: FormData, deps: Deps = {}): Promise<InstructorEditResult> {
  const authz = await authorizeAdminCaller(deps.loadSession, { section: "instructors", level: "manage" })
  if (!authz.ok) return { ok: false, message: authz.message }

  const number = String(formData.get("instructorNumber") ?? "").trim().toUpperCase()
  if (!/^INS-\d{4}-\d{3,}$/.test(number)) return { ok: false, message: "A valid instructor ID is required." }

  const supabase = await (deps.createSessionClient ?? createClient)()
  const [rows, opts] = await Promise.all([loadRows(supabase, number), loadInstructorFormOptions()])
  if ("error" in rows) return { ok: false, message: "Instructor could not be loaded." }
  if ("notFound" in rows) return { ok: false, message: "Instructor was not found." }

  const form: InstructorFormState = {
    ...emptyInstructorForm(),
    ...(rows.record ? dbToInstructorForm(rows.record) : {}),
    ...readForm(formData),
    email: str(rows.profile, "email") || str(rows.record, "email"),
    // Not edited here; satisfies the wizard's employment-step rule.
    temporaryPassword: "unchanged-password",
  }

  const steps = rows.record
    ? (["personal", "contact", "emergency", "qualifications", "experience", "employment"] as const)
    : (["personal", "employment"] as const)
  const fieldErrors: Partial<Record<InstructorEditField, string>> = {}
  for (const step of steps) {
    for (const issue of validateInstructorStep(step, form, opts.ok ? opts.options : undefined)) {
      const field = issue.field as InstructorEditField
      if ((INSTRUCTOR_EDIT_FIELDS as readonly string[]).includes(field) && !fieldErrors[field]) {
        fieldErrors[field] = issue.message
      }
    }
  }
  if (Object.keys(fieldErrors).length) {
    return { ok: false, message: "Please fix the highlighted fields.", fieldErrors }
  }

  const { data, error } = await supabase.rpc("admin_update_instructor_details", {
    p_instructor_number: number,
    p_details: instructorFormToDb(form),
  })
  if (error) {
    if (error.code === "42501") return { ok: false, message: "You do not have permission to edit instructors." }
    if (error.code === "22023") return { ok: false, message: error.message }
    return { ok: false, message: "Changes could not be saved. Please check the details and try again." }
  }
  if (!data) return { ok: false, message: "Instructor was not found." }
  return { ok: true, message: "Instructor details saved." }
}
