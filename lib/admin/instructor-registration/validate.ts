/** Instructor registration validation and form ⇄ DB mapping. Shared by client and server. */

import {
  ACADEMIC_TITLES,
  DEGREE_VALUES,
  EMPLOYMENT_TYPES,
  INSTRUCTOR_DOCUMENT_LABELS,
  INSTRUCTOR_DOCUMENT_TYPES,
  INSTRUCTOR_STEPS,
  REQUIRED_INSTRUCTOR_DOCUMENTS,
  TEACHING_LANGUAGES,
  type InstructorDocumentMeta,
  type InstructorDocumentType,
  type InstructorFormOptions,
  type InstructorFormState,
  type InstructorStep,
} from "@/lib/admin/instructor-registration/types"
import {
  isoYearsBefore,
  normalizeEmail,
  normalizeName,
  normalizePhone,
  type FieldIssue,
} from "@/lib/admin/student-registration/validate"

export type { FieldIssue }

export const MIN_INSTRUCTOR_AGE = 18
export const MAX_INSTRUCTOR_AGE = 80

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/
const PHONE_RE = /^[+0-9][0-9\s()-]{6,24}$/
const GENDERS = ["male", "female", "other", "prefer_not_to_say"]
const MARITAL = ["single", "married", "divorced", "widowed", "other"]

function trim(value: string | null | undefined): string {
  return typeof value === "string" ? value.trim() : ""
}

function emptyToNull(value: string): string | null {
  const t = trim(value)
  return t ? t : null
}

function isValidDate(iso: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(iso)) return false
  const d = new Date(`${iso}T00:00:00Z`)
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === iso
}

function validPhone(value: string): boolean {
  return PHONE_RE.test(normalizePhone(value))
}

export function validateInstructorStep(
  step: InstructorStep,
  form: InstructorFormState,
  options?: InstructorFormOptions,
  documents: InstructorDocumentMeta[] = [],
): FieldIssue[] {
  const issues: FieldIssue[] = []
  const add = (field: string, message: string) => issues.push({ field, message })

  if (step === "personal") {
    if (!normalizeName(form.firstName)) add("firstName", "First name is required.")
    if (!normalizeName(form.lastName)) add("lastName", "Last name is required.")
    if (!GENDERS.includes(form.gender)) add("gender", "Select a gender.")
    if (!form.dateOfBirth || !isValidDate(form.dateOfBirth)) {
      add("dateOfBirth", "Enter a valid date of birth.")
    } else if (form.dateOfBirth > isoYearsBefore(MIN_INSTRUCTOR_AGE)) {
      add("dateOfBirth", `Instructor must be at least ${MIN_INSTRUCTOR_AGE} years old. Check the date of birth.`)
    } else if (form.dateOfBirth < isoYearsBefore(MAX_INSTRUCTOR_AGE)) {
      add("dateOfBirth", `Date of birth is more than ${MAX_INSTRUCTOR_AGE} years ago. Check the year.`)
    }
    if (!trim(form.nationality)) add("nationality", "Nationality is required.")
    if (!trim(form.nationalId)) add("nationalId", "National ID or passport number is required.")
    if (form.maritalStatus && !MARITAL.includes(form.maritalStatus)) {
      add("maritalStatus", "Invalid marital status.")
    }
  }

  if (step === "contact") {
    if (!trim(form.phone) || !validPhone(form.phone)) add("phone", "Enter a valid primary phone number.")
    if (form.whatsappPhone && !validPhone(form.whatsappPhone)) add("whatsappPhone", "Enter a valid WhatsApp number.")
    if (!EMAIL_RE.test(normalizeEmail(form.email))) add("email", "Enter a valid email address. It becomes the login.")
    if (!trim(form.country)) add("country", "Country is required.")
    if (!trim(form.city)) add("city", "City is required.")
  }

  if (step === "emergency") {
    if (!normalizeName(form.emergencyFullName)) add("emergencyFullName", "Emergency contact name is required.")
    if (!trim(form.emergencyRelationship)) add("emergencyRelationship", "Select a relationship.")
    if (!trim(form.emergencyPhone) || !validPhone(form.emergencyPhone)) {
      add("emergencyPhone", "Enter a valid emergency phone number.")
    }
    if (form.emergencyAltPhone && !validPhone(form.emergencyAltPhone)) {
      add("emergencyAltPhone", "Enter a valid alternative phone number.")
    }
  }

  if (step === "qualifications") {
    if (!DEGREE_VALUES.includes(form.highestDegree as (typeof DEGREE_VALUES)[number])) {
      add("highestDegree", "Select the highest degree.")
    }
    if (!trim(form.fieldOfStudy)) add("fieldOfStudy", "Field of study is required.")
    if (!trim(form.degreeInstitution)) add("degreeInstitution", "Institution is required.")
    const year = Number(form.degreeYear)
    const thisYear = new Date().getUTCFullYear()
    if (!form.degreeYear || !Number.isInteger(year) || year < 1950 || year > thisYear) {
      add("degreeYear", `Enter a graduation year between 1950 and ${thisYear}.`)
    }
    if (form.teachingLanguages.length === 0) {
      add("teachingLanguages", "Select at least one teaching language.")
    } else if (form.teachingLanguages.some((lang) => !(TEACHING_LANGUAGES as readonly string[]).includes(lang))) {
      add("teachingLanguages", "Unknown teaching language.")
    }
  }

  if (step === "experience") {
    const years = Number(form.yearsExperience)
    if (form.yearsExperience === "" || !Number.isInteger(years) || years < 0 || years > 60) {
      add("yearsExperience", "Enter years of teaching experience (0–60).")
    }
    if (!trim(form.specialization)) add("specialization", "Specialization / subjects is required.")
    if (form.bio.length > 2000) add("bio", "Bio must be 2000 characters or fewer.")
  }

  if (step === "employment") {
    if (!form.facultyId) add("facultyId", "Select a faculty.")
    if (!form.departmentId) {
      add("departmentId", "Select a department.")
    } else if (options) {
      const department = options.departments.find((d) => d.id === form.departmentId)
      if (!department || department.facultyId !== form.facultyId) {
        add("departmentId", "Department does not belong to the selected faculty.")
      }
    }
    if (!ACADEMIC_TITLES.includes(form.academicTitle as (typeof ACADEMIC_TITLES)[number])) {
      add("academicTitle", "Select an academic title.")
    }
    if (!EMPLOYMENT_TYPES.includes(form.employmentType as (typeof EMPLOYMENT_TYPES)[number])) {
      add("employmentType", "Select an employment type.")
    }
    if (!form.employmentStartDate || !isValidDate(form.employmentStartDate)) {
      add("employmentStartDate", "Enter a valid start date.")
    }
    if (form.contractEndDate) {
      if (!isValidDate(form.contractEndDate)) {
        add("contractEndDate", "Enter a valid contract end date.")
      } else if (form.employmentStartDate && form.contractEndDate < form.employmentStartDate) {
        add("contractEndDate", "Contract end date must be on or after the start date.")
      }
    } else if (form.employmentType === "contract" || form.employmentType === "visiting") {
      add("contractEndDate", "Contract and visiting instructors need a contract end date.")
    }
    if (form.temporaryPassword.length < 8) {
      add("temporaryPassword", "Temporary password must be at least 8 characters.")
    }
  }

  if (step === "documents") {
    for (const type of REQUIRED_INSTRUCTOR_DOCUMENTS) {
      if (!documents.some((doc) => doc.documentType === type)) {
        add(type, `${INSTRUCTOR_DOCUMENT_LABELS[type]} is required.`)
      }
    }
  }

  if (step === "review") {
    for (const s of INSTRUCTOR_STEPS) {
      if (s !== "review") issues.push(...validateInstructorStep(s, form, options, documents))
    }
  }

  return issues
}

export function isInstructorDocumentType(value: string): value is InstructorDocumentType {
  return (INSTRUCTOR_DOCUMENT_TYPES as readonly string[]).includes(value)
}

export function instructorFormToDb(form: InstructorFormState) {
  const int = (value: string) => (value.trim() === "" ? null : Number(value))
  return {
    first_name: normalizeName(form.firstName),
    middle_name: emptyToNull(normalizeName(form.middleName)),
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
    emergency_full_name: emptyToNull(normalizeName(form.emergencyFullName)),
    emergency_relationship: emptyToNull(form.emergencyRelationship),
    emergency_phone: emptyToNull(normalizePhone(form.emergencyPhone)),
    emergency_alt_phone: emptyToNull(normalizePhone(form.emergencyAltPhone)),
    emergency_address: emptyToNull(form.emergencyAddress),
    highest_degree: form.highestDegree || null,
    field_of_study: emptyToNull(form.fieldOfStudy),
    degree_institution: emptyToNull(form.degreeInstitution),
    degree_country: emptyToNull(form.degreeCountry),
    degree_year: int(form.degreeYear),
    other_certifications: emptyToNull(form.otherCertifications),
    teaching_languages: form.teachingLanguages,
    years_experience: int(form.yearsExperience),
    previous_employer: emptyToNull(form.previousEmployer),
    previous_position: emptyToNull(form.previousPosition),
    specialization: emptyToNull(form.specialization),
    bio: emptyToNull(form.bio),
    faculty_id: form.facultyId || null,
    department_id: form.departmentId || null,
    academic_title: form.academicTitle || null,
    employment_type: form.employmentType || null,
    employment_start_date: form.employmentStartDate || null,
    contract_end_date: form.contractEndDate || null,
  }
}

export function dbToInstructorForm(row: Record<string, unknown>): Partial<InstructorFormState> {
  const str = (key: string) => (typeof row[key] === "string" ? (row[key] as string) : "")
  const num = (key: string) => (typeof row[key] === "number" ? String(row[key]) : "")
  return {
    firstName: str("first_name"),
    middleName: str("middle_name"),
    lastName: str("last_name"),
    gender: str("gender") as InstructorFormState["gender"],
    dateOfBirth: str("date_of_birth"),
    placeOfBirth: str("place_of_birth"),
    nationality: str("nationality") || "Somali",
    nationalId: str("national_id"),
    maritalStatus: str("marital_status") as InstructorFormState["maritalStatus"],
    phone: str("phone"),
    whatsappPhone: str("whatsapp_phone"),
    email: str("email"),
    country: str("country") || "Somalia",
    stateRegion: str("state_region"),
    city: str("city"),
    residentialAddress: str("residential_address"),
    emergencyFullName: str("emergency_full_name"),
    emergencyRelationship: str("emergency_relationship"),
    emergencyPhone: str("emergency_phone"),
    emergencyAltPhone: str("emergency_alt_phone"),
    emergencyAddress: str("emergency_address"),
    highestDegree: str("highest_degree") as InstructorFormState["highestDegree"],
    fieldOfStudy: str("field_of_study"),
    degreeInstitution: str("degree_institution"),
    degreeCountry: str("degree_country"),
    degreeYear: num("degree_year"),
    otherCertifications: str("other_certifications"),
    teachingLanguages: Array.isArray(row.teaching_languages)
      ? (row.teaching_languages as unknown[]).filter((v): v is string => typeof v === "string")
      : [],
    yearsExperience: num("years_experience"),
    previousEmployer: str("previous_employer"),
    previousPosition: str("previous_position"),
    specialization: str("specialization"),
    bio: str("bio"),
    facultyId: str("faculty_id"),
    departmentId: str("department_id"),
    academicTitle: str("academic_title") as InstructorFormState["academicTitle"],
    employmentType: str("employment_type") as InstructorFormState["employmentType"],
    employmentStartDate: str("employment_start_date"),
    contractEndDate: str("contract_end_date"),
  }
}
