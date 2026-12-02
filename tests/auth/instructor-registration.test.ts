import { describe, expect, it } from "vitest"

import { runRegisterInstructor } from "@/lib/admin/instructor-registration/register"
import {
  emptyInstructorForm,
  type InstructorFormOptions,
  type InstructorFormState,
} from "@/lib/admin/instructor-registration/types"
import {
  MIN_INSTRUCTOR_AGE,
  dbToInstructorForm,
  instructorFormToDb,
  validateInstructorStep,
} from "@/lib/admin/instructor-registration/validate"
import { isoYearsBefore } from "@/lib/admin/student-registration/validate"
import type { PortalSession } from "@/lib/auth/access"

const OPTIONS: InstructorFormOptions = {
  faculties: [
    { id: "f1", code: "FCIT", name: "Computing" },
    { id: "f2", code: "FBM", name: "Business" },
  ],
  departments: [
    { id: "d1", code: "CS", name: "Computer Science", facultyId: "f1" },
    { id: "d2", code: "ACC", name: "Accounting", facultyId: "f2" },
  ],
}

function complete(): InstructorFormState {
  return {
    ...emptyInstructorForm(),
    firstName: "Hodan",
    lastName: "Ali",
    gender: "female",
    dateOfBirth: "1990-04-12",
    nationality: "Somali",
    nationalId: "SO-123456",
    phone: "+252 61 555 0101",
    email: "hodan@ppc.test",
    city: "Garowe",
    emergencyFullName: "Ahmed Ali",
    emergencyRelationship: "Sibling",
    emergencyPhone: "+252 61 555 0102",
    highestDegree: "master",
    fieldOfStudy: "Computer Science",
    degreeInstitution: "University of Nairobi",
    degreeYear: "2016",
    teachingLanguages: ["Somali", "English"],
    yearsExperience: "6",
    specialization: "Databases",
    facultyId: "f1",
    departmentId: "d1",
    academicTitle: "lecturer",
    employmentType: "full_time",
    employmentStartDate: "2026-12-01",
    temporaryPassword: "Temp-pass-123",
  }
}

const DOCS = ["photo", "national_id", "cv", "degree_certificate"].map((type, i) => ({
  id: `doc${i}`,
  documentType: type as never,
  fileName: `${type}.pdf`,
  storagePath: `instructor/x/${type}/a.pdf`,
  mimeType: "application/pdf",
  byteSize: 1000,
}))

function fields(step: Parameters<typeof validateInstructorStep>[0], form: InstructorFormState, docs = DOCS) {
  return validateInstructorStep(step, form, OPTIONS, docs).map((i) => i.field)
}

describe("validateInstructorStep", () => {
  it("accepts a complete registration", () => {
    expect(validateInstructorStep("review", complete(), OPTIONS, DOCS)).toEqual([])
  })

  it("requires the instructor to be at least 18", () => {
    const form = { ...complete(), dateOfBirth: isoYearsBefore(MIN_INSTRUCTOR_AGE - 1) }
    expect(fields("personal", form)).toContain("dateOfBirth")
    expect(fields("personal", { ...form, dateOfBirth: isoYearsBefore(MIN_INSTRUCTOR_AGE) })).toEqual([])
  })

  it("requires national ID and a teaching language", () => {
    expect(fields("personal", { ...complete(), nationalId: "" })).toContain("nationalId")
    expect(fields("qualifications", { ...complete(), teachingLanguages: [] })).toContain("teachingLanguages")
  })

  it("rejects a department from another faculty", () => {
    expect(fields("employment", { ...complete(), departmentId: "d2" })).toContain("departmentId")
  })

  it("requires a contract end date for contract and visiting staff, not before the start", () => {
    expect(fields("employment", { ...complete(), employmentType: "contract" })).toContain("contractEndDate")
    expect(
      fields("employment", { ...complete(), employmentType: "contract", contractEndDate: "2026-01-01" }),
    ).toContain("contractEndDate")
    expect(fields("employment", { ...complete(), employmentType: "contract", contractEndDate: "2027-06-30" })).toEqual([])
  })

  it("requires the four mandatory documents", () => {
    expect(fields("documents", complete(), DOCS.slice(0, 2))).toEqual(["cv", "degree_certificate"])
  })

  it("caps experience at 60 years", () => {
    expect(fields("experience", { ...complete(), yearsExperience: "61" })).toContain("yearsExperience")
  })
})

describe("instructor form ⇄ DB mapping", () => {
  it("round-trips the saved fields", () => {
    const form = complete()
    const back = dbToInstructorForm(instructorFormToDb(form) as Record<string, unknown>)
    expect(back).toMatchObject({
      firstName: "Hodan",
      email: "hodan@ppc.test",
      degreeYear: "2016",
      yearsExperience: "6",
      teachingLanguages: ["Somali", "English"],
      academicTitle: "lecturer",
    })
  })

  it("never puts the temporary password in the DB payload", () => {
    expect(JSON.stringify(instructorFormToDb(complete()))).not.toContain("Temp-pass-123")
  })
})

describe("runRegisterInstructor guards", () => {
  const session = (roles: PortalSession["roles"]): PortalSession => ({
    userId: "u1",
    email: "a@ppc.test",
    roles,
    displayName: "A",
    initials: "A",
    mustChangePassword: false,
  })

  it("refuses when account provisioning is switched off", async () => {
    const result = await runRegisterInstructor(
      { admissionId: "x", form: complete() },
      { env: {}, loadSession: async () => session(["admin"]) },
    )
    expect(result).toMatchObject({ ok: false, code: "misconfigured" })
  })

  it("refuses non-admins", async () => {
    const result = await runRegisterInstructor(
      { admissionId: "x", form: complete() },
      { writesEnabled: true, loadSession: async () => session(["instructor"]) },
    )
    expect(result).toMatchObject({ ok: false, code: "forbidden" })
  })
})
