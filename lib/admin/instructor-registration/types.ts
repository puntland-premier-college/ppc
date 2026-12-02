/** Admin instructor registration domain types. Safe for client and server. */

export const INSTRUCTOR_STEPS = [
  "personal",
  "contact",
  "emergency",
  "qualifications",
  "experience",
  "employment",
  "documents",
  "review",
] as const

export type InstructorStep = (typeof INSTRUCTOR_STEPS)[number]

export const INSTRUCTOR_STEP_LABELS: Record<InstructorStep, string> = {
  personal: "Personal Information",
  contact: "Contact & Address",
  emergency: "Emergency Contact",
  qualifications: "Qualifications",
  experience: "Experience",
  employment: "Employment at PPC",
  documents: "Required Documents",
  review: "Review & Confirmation",
}

export const DEGREE_VALUES = ["diploma", "bachelor", "master", "phd", "other"] as const
export type DegreeValue = (typeof DEGREE_VALUES)[number]
export const DEGREE_LABELS: Record<DegreeValue, string> = {
  diploma: "Diploma",
  bachelor: "Bachelor's Degree",
  master: "Master's Degree",
  phd: "PhD / Doctorate",
  other: "Other",
}

export const ACADEMIC_TITLES = [
  "teaching_assistant",
  "lecturer",
  "senior_lecturer",
  "assistant_professor",
  "associate_professor",
  "professor",
] as const
export type AcademicTitle = (typeof ACADEMIC_TITLES)[number]
export const ACADEMIC_TITLE_LABELS: Record<AcademicTitle, string> = {
  teaching_assistant: "Teaching Assistant",
  lecturer: "Lecturer",
  senior_lecturer: "Senior Lecturer",
  assistant_professor: "Assistant Professor",
  associate_professor: "Associate Professor",
  professor: "Professor",
}

export const EMPLOYMENT_TYPES = ["full_time", "part_time", "visiting", "contract"] as const
export type EmploymentType = (typeof EMPLOYMENT_TYPES)[number]
export const EMPLOYMENT_TYPE_LABELS: Record<EmploymentType, string> = {
  full_time: "Full-time",
  part_time: "Part-time",
  visiting: "Visiting",
  contract: "Contract",
}

export const TEACHING_LANGUAGES = ["Somali", "English", "Arabic"] as const

export const INSTRUCTOR_DOCUMENT_TYPES = [
  "photo",
  "national_id",
  "cv",
  "degree_certificate",
  "transcript",
  "other",
] as const
export type InstructorDocumentType = (typeof INSTRUCTOR_DOCUMENT_TYPES)[number]

/** Must match the DB trigger enforce_instructor_admission_documents(). */
export const REQUIRED_INSTRUCTOR_DOCUMENTS: readonly InstructorDocumentType[] = [
  "photo",
  "national_id",
  "cv",
  "degree_certificate",
]

export const INSTRUCTOR_DOCUMENT_LABELS: Record<InstructorDocumentType, string> = {
  photo: "Passport-size Photograph",
  national_id: "National ID / Passport",
  cv: "CV / Résumé",
  degree_certificate: "Highest Degree Certificate",
  transcript: "Academic Transcript",
  other: "Other Certificates",
}

export type InstructorDocumentMeta = {
  id: string
  documentType: InstructorDocumentType
  fileName: string
  storagePath: string
  mimeType: string
  byteSize: number
}

export type InstructorFormState = {
  // Personal
  firstName: string
  middleName: string
  lastName: string
  gender: "" | "male" | "female" | "other" | "prefer_not_to_say"
  dateOfBirth: string
  placeOfBirth: string
  nationality: string
  nationalId: string
  maritalStatus: "" | "single" | "married" | "divorced" | "widowed" | "other"
  // Contact
  phone: string
  whatsappPhone: string
  email: string
  country: string
  stateRegion: string
  city: string
  residentialAddress: string
  // Emergency
  emergencyFullName: string
  emergencyRelationship: string
  emergencyPhone: string
  emergencyAltPhone: string
  emergencyAddress: string
  // Qualifications
  highestDegree: DegreeValue | ""
  fieldOfStudy: string
  degreeInstitution: string
  degreeCountry: string
  degreeYear: string
  otherCertifications: string
  teachingLanguages: string[]
  // Experience
  yearsExperience: string
  previousEmployer: string
  previousPosition: string
  specialization: string
  bio: string
  // Employment
  facultyId: string
  departmentId: string
  academicTitle: AcademicTitle | ""
  employmentType: EmploymentType | ""
  employmentStartDate: string
  contractEndDate: string
  temporaryPassword: string
  accountStatus: "Active" | "Pending"
}

export type InstructorFormOptions = {
  faculties: Array<{ id: string; code: string; name: string }>
  departments: Array<{ id: string; code: string; name: string; facultyId: string }>
}

export function emptyInstructorForm(): InstructorFormState {
  return {
    firstName: "",
    middleName: "",
    lastName: "",
    gender: "",
    dateOfBirth: "",
    placeOfBirth: "",
    nationality: "Somali",
    nationalId: "",
    maritalStatus: "",
    phone: "",
    whatsappPhone: "",
    email: "",
    country: "Somalia",
    stateRegion: "",
    city: "",
    residentialAddress: "",
    emergencyFullName: "",
    emergencyRelationship: "",
    emergencyPhone: "",
    emergencyAltPhone: "",
    emergencyAddress: "",
    highestDegree: "",
    fieldOfStudy: "",
    degreeInstitution: "",
    degreeCountry: "",
    degreeYear: "",
    otherCertifications: "",
    teachingLanguages: [],
    yearsExperience: "",
    previousEmployer: "",
    previousPosition: "",
    specialization: "",
    bio: "",
    facultyId: "",
    departmentId: "",
    academicTitle: "",
    employmentType: "",
    employmentStartDate: new Date().toISOString().slice(0, 10),
    contractEndDate: "",
    temporaryPassword: "",
    accountStatus: "Active",
  }
}
