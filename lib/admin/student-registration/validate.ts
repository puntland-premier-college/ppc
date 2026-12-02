import {
  ADMISSION_TYPES,
  DOCUMENT_TYPES,
  GENDER_VALUES,
  MARITAL_STATUS_VALUES,
  STUDY_LEVELS,
  type AdmissionDocumentMeta,
  type AdmissionDocumentType,
  type AdmissionFormState,
  type AdmissionStep,
  type RegistrationFormOptions,
} from "@/lib/admin/student-registration/types"

export type FieldIssue = { field: string; message: string }

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/
const PHONE_RE = /^[+0-9][0-9\s()-]{6,24}$/

function trim(value: string | undefined | null): string {
  return typeof value === "string" ? value.trim() : ""
}

function emptyToNull(value: string): string | null {
  const t = trim(value)
  return t.length ? t : null
}

function isValidDate(iso: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(iso)) return false
  const d = new Date(`${iso}T00:00:00Z`)
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === iso
}

function todayIso(): string {
  return new Date().toISOString().slice(0, 10)
}

/** Youngest age accepted at admission. Catches today's date picked by mistake. */
export const MIN_STUDENT_AGE = 14
/** Oldest age accepted; catches century typos such as 1906 for 2006. */
export const MAX_STUDENT_AGE = 100

/**
 * The calendar date `years` before `today` (YYYY-MM-DD, UTC like todayIso).
 * 29 Feb falls back to 28 Feb in non-leap target years.
 */
export function isoYearsBefore(years: number, today: string = todayIso()): string {
  const [y, m, d] = today.split("-").map(Number)
  const year = y - years
  const lastDay = new Date(Date.UTC(year, m, 0)).getUTCDate()
  const day = Math.min(d, lastDay)
  return `${String(year).padStart(4, "0")}-${String(m).padStart(2, "0")}-${String(day).padStart(2, "0")}`
}

export function normalizeName(value: string): string {
  return trim(value).replace(/\s+/g, " ")
}

export function normalizeEmail(value: string): string {
  return trim(value).toLowerCase()
}

export function normalizePhone(value: string): string {
  return trim(value).replace(/\s+/g, " ")
}

export function validateStep(
  step: AdmissionStep,
  form: AdmissionFormState,
  options?: RegistrationFormOptions,
  documents?: AdmissionDocumentMeta[],
): FieldIssue[] {
  const issues: FieldIssue[] = []

  if (step === "personal") {
    if (normalizeName(form.firstName).length < 1) {
      issues.push({ field: "firstName", message: "First name is required." })
    }
    if (normalizeName(form.lastName).length < 1) {
      issues.push({ field: "lastName", message: "Last name is required." })
    }
    if (!GENDER_VALUES.includes(form.gender as (typeof GENDER_VALUES)[number])) {
      issues.push({ field: "gender", message: "Select a gender." })
    }
    if (!form.dateOfBirth || !isValidDate(form.dateOfBirth)) {
      issues.push({ field: "dateOfBirth", message: "Enter a valid date of birth." })
    } else if (form.dateOfBirth > todayIso()) {
      issues.push({
        field: "dateOfBirth",
        message: "Date of birth cannot be in the future.",
      })
    } else if (form.dateOfBirth > isoYearsBefore(MIN_STUDENT_AGE)) {
      issues.push({
        field: "dateOfBirth",
        message: `Student must be at least ${MIN_STUDENT_AGE} years old. Check the date of birth.`,
      })
    } else if (form.dateOfBirth < isoYearsBefore(MAX_STUDENT_AGE)) {
      issues.push({
        field: "dateOfBirth",
        message: `Date of birth is more than ${MAX_STUDENT_AGE} years ago. Check the year.`,
      })
    }
    if (!trim(form.nationality)) {
      issues.push({ field: "nationality", message: "Nationality is required." })
    }
    if (
      form.maritalStatus &&
      !MARITAL_STATUS_VALUES.includes(
        form.maritalStatus as (typeof MARITAL_STATUS_VALUES)[number],
      )
    ) {
      issues.push({ field: "maritalStatus", message: "Invalid marital status." })
    }
  }

  if (step === "contact") {
    if (!trim(form.phone) || !PHONE_RE.test(normalizePhone(form.phone))) {
      issues.push({ field: "phone", message: "Enter a valid primary phone number." })
    }
    if (form.whatsappPhone && !PHONE_RE.test(normalizePhone(form.whatsappPhone))) {
      issues.push({
        field: "whatsappPhone",
        message: "Enter a valid WhatsApp number.",
      })
    }
    if (!EMAIL_RE.test(normalizeEmail(form.email))) {
      issues.push({ field: "email", message: "Enter a valid email address." })
    }
    if (!trim(form.country)) {
      issues.push({ field: "country", message: "Country is required." })
    }
    if (!trim(form.stateRegion)) {
      issues.push({ field: "stateRegion", message: "State / region is required." })
    }
    if (!trim(form.city)) {
      issues.push({ field: "city", message: "City is required." })
    }
  }

  if (step === "guardian") {
    if (!form.selfResponsible) {
      if (!normalizeName(form.guardianFullName)) {
        issues.push({
          field: "guardianFullName",
          message: "Guardian full name is required.",
        })
      }
      if (!trim(form.guardianRelationship)) {
        issues.push({
          field: "guardianRelationship",
          message: "Guardian relationship is required.",
        })
      }
      if (!trim(form.guardianPhone) || !PHONE_RE.test(normalizePhone(form.guardianPhone))) {
        issues.push({
          field: "guardianPhone",
          message: "Enter a valid guardian phone number.",
        })
      }
      if (form.guardianEmail && !EMAIL_RE.test(normalizeEmail(form.guardianEmail))) {
        issues.push({
          field: "guardianEmail",
          message: "Enter a valid guardian email.",
        })
      }
    }
  }

  if (step === "emergency") {
    if (!normalizeName(form.emergencyFullName)) {
      issues.push({
        field: "emergencyFullName",
        message: "Emergency contact name is required.",
      })
    }
    if (!trim(form.emergencyRelationship)) {
      issues.push({
        field: "emergencyRelationship",
        message: "Emergency contact relationship is required.",
      })
    }
    if (
      !trim(form.emergencyPhone) ||
      !PHONE_RE.test(normalizePhone(form.emergencyPhone))
    ) {
      issues.push({
        field: "emergencyPhone",
        message: "Enter a valid emergency phone number.",
      })
    }
    if (
      normalizePhone(form.emergencyPhone) &&
      normalizePhone(form.phone) &&
      normalizePhone(form.emergencyPhone) === normalizePhone(form.phone)
    ) {
      issues.push({
        field: "emergencyPhone",
        message: "Emergency phone should differ from the student primary phone.",
      })
    }
  }

  if (step === "education") {
    if (!trim(form.highestEducationLevel)) {
      issues.push({
        field: "highestEducationLevel",
        message: "Highest education level is required.",
      })
    }
    if (!trim(form.previousSchool)) {
      issues.push({
        field: "previousSchool",
        message: "Previous school / institution is required.",
      })
    }
    if (!trim(form.qualificationObtained)) {
      issues.push({
        field: "qualificationObtained",
        message: "Qualification obtained is required.",
      })
    }
    if (form.graduationYear) {
      const year = Number(form.graduationYear)
      if (!Number.isInteger(year) || year < 1950 || year > 2100) {
        issues.push({
          field: "graduationYear",
          message: "Enter a valid graduation year.",
        })
      }
    } else {
      issues.push({
        field: "graduationYear",
        message: "Graduation year is required.",
      })
    }

    if (form.admissionType === "transfer") {
      if (!trim(form.transferPreviousInstitution)) {
        issues.push({
          field: "transferPreviousInstitution",
          message: "Previous institution is required for transfer students.",
        })
      }
      if (!trim(form.transferPreviousProgram)) {
        issues.push({
          field: "transferPreviousProgram",
          message: "Previous program is required for transfer students.",
        })
      }
    }
  }

  if (step === "admission") {
    if (!form.admissionDate || !isValidDate(form.admissionDate)) {
      issues.push({ field: "admissionDate", message: "Enter a valid admission date." })
    }
    if (!ADMISSION_TYPES.includes(form.admissionType as (typeof ADMISSION_TYPES)[number])) {
      issues.push({ field: "admissionType", message: "Select admission type." })
    }
    if (!STUDY_LEVELS.includes(form.studyLevel as (typeof STUDY_LEVELS)[number])) {
      issues.push({ field: "studyLevel", message: "Select study level." })
    }
    if (!form.facultyId) {
      issues.push({ field: "facultyId", message: "Select a faculty." })
    }
    if (!form.departmentId) {
      issues.push({ field: "departmentId", message: "Select a department." })
    }
    if (!form.programId) {
      issues.push({ field: "programId", message: "Select a program." })
    }
    if (!form.academicYearId) {
      issues.push({ field: "academicYearId", message: "Select an academic year." })
    }
    if (!form.semesterId) {
      issues.push({ field: "semesterId", message: "Select a semester / intake." })
    }
    if (form.temporaryPassword.length < 8) {
      issues.push({
        field: "temporaryPassword",
        message: "Temporary password must be at least 8 characters.",
      })
    }

    if (options) {
      const faculty = options.faculties.find((f) => f.id === form.facultyId)
      const department = options.departments.find((d) => d.id === form.departmentId)
      const program = options.programs.find((p) => p.id === form.programId)
      const year = options.academicYears.find((y) => y.id === form.academicYearId)
      const semester = options.semesters.find((s) => s.id === form.semesterId)

      if (form.facultyId && !faculty) {
        issues.push({ field: "facultyId", message: "Selected faculty is invalid." })
      }
      if (department && department.facultyId !== form.facultyId) {
        issues.push({
          field: "departmentId",
          message: "Department does not belong to the selected faculty.",
        })
      }
      if (program && program.departmentId !== form.departmentId) {
        issues.push({
          field: "programId",
          message: "Program does not belong to the selected department.",
        })
      }
      if (program && form.studyLevel && program.type !== form.studyLevel) {
        issues.push({
          field: "programId",
          message: "Program does not match the selected study level.",
        })
      }
      if (form.academicYearId && !year) {
        issues.push({
          field: "academicYearId",
          message: "Selected academic year is invalid.",
        })
      }
      if (semester && semester.academicYearId !== form.academicYearId) {
        issues.push({
          field: "semesterId",
          message: "Semester does not belong to the selected academic year.",
        })
      }
    }
  }

  if (step === "documents") {
    const docs = documents ?? []
    const has = (type: AdmissionDocumentType) =>
      docs.some((d) => d.documentType === type)

    if (!has("photo")) {
      issues.push({ field: "photo", message: "Passport-size photograph is required." })
    }
    if (!has("certificate")) {
      issues.push({
        field: "certificate",
        message: "Secondary school certificate is required.",
      })
    }
    if (!has("transcript")) {
      issues.push({
        field: "transcript",
        message: "Academic transcript is required.",
      })
    }
    if (form.admissionType === "transfer" && !has("transfer_documents")) {
      issues.push({
        field: "transfer_documents",
        message: "Transfer supporting documents are required.",
      })
    }
  }

  if (step === "review") {
    for (const s of [
      "personal",
      "contact",
      "guardian",
      "emergency",
      "education",
      "admission",
      "documents",
    ] as const) {
      issues.push(...validateStep(s, form, options, documents))
    }
  }

  return issues
}

export function formStateToDbPayload(form: AdmissionFormState) {
  return {
    first_name: normalizeName(form.firstName),
    middle_name: emptyToNull(form.middleName),
    last_name: normalizeName(form.lastName),
    gender: form.gender || null,
    date_of_birth: form.dateOfBirth || null,
    place_of_birth: emptyToNull(form.placeOfBirth),
    nationality: emptyToNull(form.nationality),
    national_id: emptyToNull(form.nationalId),
    marital_status: form.maritalStatus || null,
    phone: emptyToNull(normalizePhone(form.phone)),
    whatsapp_phone: emptyToNull(normalizePhone(form.whatsappPhone)),
    email: normalizeEmail(form.email),
    country: trim(form.country) || "Somalia",
    state_region: emptyToNull(form.stateRegion),
    city: emptyToNull(form.city),
    residential_address: emptyToNull(form.residentialAddress),
    self_responsible: Boolean(form.selfResponsible),
    guardian_full_name: form.selfResponsible
      ? null
      : emptyToNull(normalizeName(form.guardianFullName)),
    guardian_relationship: form.selfResponsible
      ? null
      : emptyToNull(form.guardianRelationship),
    guardian_phone: form.selfResponsible
      ? null
      : emptyToNull(normalizePhone(form.guardianPhone)),
    guardian_alt_phone: form.selfResponsible
      ? null
      : emptyToNull(normalizePhone(form.guardianAltPhone)),
    guardian_email: form.selfResponsible
      ? null
      : emptyToNull(normalizeEmail(form.guardianEmail)),
    guardian_occupation: form.selfResponsible
      ? null
      : emptyToNull(form.guardianOccupation),
    guardian_address: form.selfResponsible
      ? null
      : emptyToNull(form.guardianAddress),
    emergency_full_name: emptyToNull(normalizeName(form.emergencyFullName)),
    emergency_relationship: emptyToNull(form.emergencyRelationship),
    emergency_phone: emptyToNull(normalizePhone(form.emergencyPhone)),
    emergency_alt_phone: emptyToNull(normalizePhone(form.emergencyAltPhone)),
    emergency_address: emptyToNull(form.emergencyAddress),
    highest_education_level: emptyToNull(form.highestEducationLevel),
    previous_school: emptyToNull(form.previousSchool),
    previous_school_country: emptyToNull(form.previousSchoolCountry),
    previous_school_city: emptyToNull(form.previousSchoolCity),
    qualification_obtained: emptyToNull(form.qualificationObtained),
    graduation_year: form.graduationYear ? Number(form.graduationYear) : null,
    is_transfer: form.admissionType === "transfer",
    transfer_previous_institution:
      form.admissionType === "transfer"
        ? emptyToNull(form.transferPreviousInstitution)
        : null,
    transfer_previous_program:
      form.admissionType === "transfer"
        ? emptyToNull(form.transferPreviousProgram)
        : null,
    transfer_previous_student_id:
      form.admissionType === "transfer"
        ? emptyToNull(form.transferPreviousStudentId)
        : null,
    transfer_notes:
      form.admissionType === "transfer" ? emptyToNull(form.transferNotes) : null,
    admission_date: form.admissionDate || null,
    admission_type: form.admissionType || null,
    study_level: form.studyLevel || null,
    faculty_id: form.facultyId || null,
    department_id: form.departmentId || null,
    program_id: form.programId || null,
    academic_year_id: form.academicYearId || null,
    semester_id: form.semesterId || null,
  }
}

export function isDocumentType(value: string): value is AdmissionDocumentType {
  return (DOCUMENT_TYPES as readonly string[]).includes(value)
}

export function rowToFormState(row: Record<string, unknown>): Partial<AdmissionFormState> {
  const str = (key: string) =>
    typeof row[key] === "string" ? (row[key] as string) : ""
  const bool = (key: string) => Boolean(row[key])

  return {
    firstName: str("first_name"),
    middleName: str("middle_name"),
    lastName: str("last_name"),
    gender: (str("gender") as AdmissionFormState["gender"]) || "",
    dateOfBirth: str("date_of_birth"),
    placeOfBirth: str("place_of_birth"),
    nationality: str("nationality") || "Somali",
    nationalId: str("national_id"),
    maritalStatus: (str("marital_status") as AdmissionFormState["maritalStatus"]) || "",
    phone: str("phone"),
    whatsappPhone: str("whatsapp_phone"),
    email: str("email"),
    country: str("country") || "Somalia",
    stateRegion: str("state_region"),
    city: str("city"),
    residentialAddress: str("residential_address"),
    selfResponsible: bool("self_responsible"),
    guardianFullName: str("guardian_full_name"),
    guardianRelationship: str("guardian_relationship"),
    guardianPhone: str("guardian_phone"),
    guardianAltPhone: str("guardian_alt_phone"),
    guardianEmail: str("guardian_email"),
    guardianOccupation: str("guardian_occupation"),
    guardianAddress: str("guardian_address"),
    emergencyFullName: str("emergency_full_name"),
    emergencyRelationship: str("emergency_relationship"),
    emergencyPhone: str("emergency_phone"),
    emergencyAltPhone: str("emergency_alt_phone"),
    emergencyAddress: str("emergency_address"),
    highestEducationLevel: str("highest_education_level"),
    previousSchool: str("previous_school"),
    previousSchoolCountry: str("previous_school_country"),
    previousSchoolCity: str("previous_school_city"),
    qualificationObtained: str("qualification_obtained"),
    graduationYear:
      row.graduation_year != null ? String(row.graduation_year) : "",
    transferPreviousInstitution: str("transfer_previous_institution"),
    transferPreviousProgram: str("transfer_previous_program"),
    transferPreviousStudentId: str("transfer_previous_student_id"),
    transferNotes: str("transfer_notes"),
    admissionDate: str("admission_date"),
    admissionType: (str("admission_type") as AdmissionFormState["admissionType"]) || "new",
    studyLevel: (str("study_level") as AdmissionFormState["studyLevel"]) || "",
    facultyId: str("faculty_id"),
    departmentId: str("department_id"),
    programId: str("program_id"),
    academicYearId: str("academic_year_id"),
    semesterId: str("semester_id"),
  }
}
