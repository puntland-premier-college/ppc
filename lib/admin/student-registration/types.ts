/** Admin student admission & registration domain types. */

export const ADMISSION_STEPS = [
  "personal",
  "contact",
  "guardian",
  "emergency",
  "education",
  "admission",
  "documents",
  "review",
] as const

export type AdmissionStep = (typeof ADMISSION_STEPS)[number]

export const ADMISSION_STEP_LABELS: Record<AdmissionStep, string> = {
  personal: "Personal Information",
  contact: "Contact Information",
  guardian: "Parent / Guardian",
  emergency: "Emergency Contact",
  education: "Previous Education",
  admission: "Admission & Program",
  documents: "Required Documents",
  review: "Review & Confirmation",
}

export const GENDER_VALUES = ["male", "female", "other", "prefer_not_to_say"] as const
export type GenderValue = (typeof GENDER_VALUES)[number]

export const MARITAL_STATUS_VALUES = [
  "single",
  "married",
  "divorced",
  "widowed",
  "other",
] as const
export type MaritalStatusValue = (typeof MARITAL_STATUS_VALUES)[number]

export const ADMISSION_TYPES = ["new", "transfer"] as const
export type AdmissionType = (typeof ADMISSION_TYPES)[number]

export const STUDY_LEVELS = ["bachelor", "diploma"] as const
export type StudyLevel = (typeof STUDY_LEVELS)[number]

export const DOCUMENT_TYPES = [
  "photo",
  "national_id",
  "certificate",
  "transcript",
  "transfer_documents",
  "other",
] as const
export type AdmissionDocumentType = (typeof DOCUMENT_TYPES)[number]

export type AdmissionFormState = {
  // Personal
  firstName: string
  middleName: string
  lastName: string
  gender: GenderValue | ""
  dateOfBirth: string
  placeOfBirth: string
  nationality: string
  nationalId: string
  maritalStatus: MaritalStatusValue | ""
  // Contact
  phone: string
  whatsappPhone: string
  email: string
  country: string
  stateRegion: string
  city: string
  residentialAddress: string
  // Guardian
  selfResponsible: boolean
  guardianFullName: string
  guardianRelationship: string
  guardianPhone: string
  guardianAltPhone: string
  guardianEmail: string
  guardianOccupation: string
  guardianAddress: string
  // Emergency
  emergencyFullName: string
  emergencyRelationship: string
  emergencyPhone: string
  emergencyAltPhone: string
  emergencyAddress: string
  // Education
  highestEducationLevel: string
  previousSchool: string
  previousSchoolCountry: string
  previousSchoolCity: string
  qualificationObtained: string
  graduationYear: string
  // Transfer extras
  transferPreviousInstitution: string
  transferPreviousProgram: string
  transferPreviousStudentId: string
  transferNotes: string
  // Admission
  admissionDate: string
  admissionType: AdmissionType | ""
  studyLevel: StudyLevel | ""
  facultyId: string
  departmentId: string
  programId: string
  academicYearId: string
  semesterId: string
  temporaryPassword: string
  accountStatus: "Active" | "Pending"
}

export type AdmissionDocumentMeta = {
  id: string
  documentType: AdmissionDocumentType
  fileName: string
  storagePath: string
  mimeType: string
  byteSize: number
}

export type RegistrationFormOptions = {
  faculties: Array<{ id: string; code: string; name: string }>
  departments: Array<{
    id: string
    code: string
    name: string
    facultyId: string
  }>
  programs: Array<{
    id: string
    code: string
    name: string
    type: "bachelor" | "diploma"
    departmentId: string
  }>
  academicYears: Array<{ id: string; name: string; status: string }>
  semesters: Array<{
    id: string
    name: string
    semesterNumber: number
    academicYearId: string
  }>
}

export function emptyAdmissionFormState(): AdmissionFormState {
  const today = new Date().toISOString().slice(0, 10)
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
    admissionDate: today,
    admissionType: "new",
    studyLevel: "",
    facultyId: "",
    departmentId: "",
    programId: "",
    academicYearId: "",
    semesterId: "",
    temporaryPassword: "",
    accountStatus: "Active",
  }
}
