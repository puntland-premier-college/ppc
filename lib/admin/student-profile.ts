/**
 * Full admin view of one registered student: the admission record collected by
 * the registration wizard, the program enrollment, and the uploaded documents.
 * Session client only, so admin RLS decides what is readable.
 */

import type { SupabaseClient } from "@supabase/supabase-js"

import { ADMISSION_DOCUMENTS_BUCKET } from "@/lib/admin/student-registration/storage-paths"
import { createClient } from "@/lib/supabase/server"

/** Signed document links expire quickly; the page is re-rendered on each visit. */
const SIGNED_URL_SECONDS = 10 * 60

export type StudentDocument = {
  id: string
  type: string
  label: string
  fileName: string
  mimeType: string
  byteSize: number
  uploadedAt: string
  /** Short-lived signed link, or null when it could not be created. */
  url: string | null
}

export type StudentFullProfile = {
  userId: string
  /** Current values from profiles (kept up to date by Edit Student). */
  live: {
    gender: string
    placeOfBirth: string
    nationality: string
    nationalId: string
    maritalStatus: string
    whatsappPhone: string
    stateRegion: string
    city: string
    country: string
    residentialAddress: string
  }
  /** Null for students created before the admission wizard (no admission record). */
  admission: {
    id: string
    firstName: string
    middleName: string
    lastName: string
    gender: string
    dateOfBirth: string
    placeOfBirth: string
    nationality: string
    nationalId: string
    maritalStatus: string
    phone: string
    whatsappPhone: string
    email: string
    country: string
    stateRegion: string
    city: string
    residentialAddress: string
    selfResponsible: boolean
    guardian: {
      fullName: string
      relationship: string
      phone: string
      altPhone: string
      email: string
      occupation: string
      address: string
    }
    emergency: {
      fullName: string
      relationship: string
      phone: string
      altPhone: string
      address: string
    }
    education: {
      highestLevel: string
      previousSchool: string
      country: string
      city: string
      qualification: string
      graduationYear: string
    }
    transfer: {
      isTransfer: boolean
      previousInstitution: string
      previousProgram: string
      previousStudentId: string
      notes: string
    }
    admissionDate: string
    admissionType: string
    studyLevel: string
    registeredAt: string
    registeredBy: string
  } | null
  program: {
    code: string
    name: string
    type: string
    duration: string
    department: string
    faculty: string
  } | null
  academicYear: string
  semester: string
  /** The current enrollment: newest active/pending one, else the newest of any status. */
  enrollment: { id: string; status: string; date: string; semesterId: string } | null
  /** Every program enrollment, newest first. */
  enrollmentHistory: Array<{
    id: string
    programCode: string
    academicYear: string
    semester: string
    status: string
    date: string
    isCurrent: boolean
  }>
  /** Semesters a student can be moved to, oldest first. */
  semesterOptions: Array<{ id: string; label: string }>
  /** The semester right after the current one, if any. */
  suggestedNextSemesterId: string | null
  /** Active programmes a student can be enrolled in. */
  programOptions: Array<{ id: string; label: string }>
  /** Programme from the student's admission, to preselect when enrolling. */
  suggestedProgramId: string | null
  documents: StudentDocument[]
  photoUrl: string | null
}

export type StudentProfileResult =
  | { ok: true; profile: StudentFullProfile }
  | { ok: false; notFound: true }
  | { ok: false; message: string }

const DOCUMENT_LABELS: Record<string, string> = {
  photo: "Passport-size Photograph",
  national_id: "National ID / Passport",
  certificate: "Secondary School Certificate",
  transcript: "Academic Transcript",
  transfer_documents: "Transfer Supporting Documents",
  other: "Other Supporting Documents",
}
const DOCUMENT_ORDER = Object.keys(DOCUMENT_LABELS)

type Row = Record<string, unknown>

function s(row: Row | null | undefined, key: string): string {
  const value = row?.[key]
  if (typeof value === "string") return value
  if (typeof value === "number") return String(value)
  return ""
}

async function byId(
  supabase: SupabaseClient,
  table: string,
  columns: string,
  id: string,
): Promise<Row | null> {
  if (!id) return null
  const { data } = await supabase.from(table).select(columns).eq("id", id).maybeSingle()
  return (data as Row | null) ?? null
}

export async function getAdminStudentProfile(
  studentNumber: string,
  createSessionClient: () => Promise<SupabaseClient> = createClient,
): Promise<StudentProfileResult> {
  const normalized = studentNumber.trim().toUpperCase()
  if (!normalized) return { ok: false, notFound: true }

  try {
    const supabase = await createSessionClient()
    const { data: studentRow, error } = await supabase
      .from("student_profiles")
      .select("user_id")
      .eq("student_number", normalized)
      .maybeSingle()
    if (error) return { ok: false, message: "Student record could not be loaded." }
    if (!studentRow) return { ok: false, notFound: true }
    const userId = s(studentRow as Row, "user_id")

    const { data: liveRow } = await supabase
      .from("profiles")
      .select("gender, place_of_birth, nationality, national_id, marital_status, whatsapp_phone, state_region, city, country, residential_address")
      .eq("id", userId)
      .maybeSingle()
    const lr = (liveRow as Row | null) ?? null

    const { data: admissionRows } = await supabase
      .from("admission_records")
      .select("*")
      .eq("student_user_id", userId)
      .eq("status", "registered")
      .order("registered_at", { ascending: false })
      .limit(1)
    const a = ((admissionRows ?? [])[0] as Row | undefined) ?? null

    // Current placement comes from the newest active/pending enrollment, so it
    // follows "Move to next semester". The admission record is only a fallback.
    const [{ data: enrollmentRows }, { data: semesterRows }, { data: yearRows }, { data: activeProgramRows }] = await Promise.all([
      supabase
        .from("enrollments")
        .select("id, program_id, academic_year_id, semester_id, status, enrollment_date, created_at")
        .eq("student_id", userId)
        .order("enrollment_date", { ascending: false })
        .order("created_at", { ascending: false }),
      supabase.from("semesters").select("id, name, semester_number, academic_year_id, status"),
      supabase.from("academic_years").select("id, name, start_date, status"),
      supabase.from("programs").select("id, code, name, status").eq("status", "active").order("name", { ascending: true }),
    ])
    const enrollments = (enrollmentRows ?? []) as Row[]
    const enrollmentRow =
      enrollments.find((row) => ["active", "pending"].includes(s(row, "status"))) ?? enrollments[0] ?? null

    const yearsById = new Map(((yearRows ?? []) as Row[]).map((row) => [s(row, "id"), row]))
    const semestersById = new Map(((semesterRows ?? []) as Row[]).map((row) => [s(row, "id"), row]))

    // Semesters in calendar order: academic year start date, then semester number.
    const orderedSemesters = ((semesterRows ?? []) as Row[])
      .filter((row) => s(row, "status") !== "archived")
      .sort((x, y) => {
        const yx = s(yearsById.get(s(x, "academic_year_id")), "start_date")
        const yy = s(yearsById.get(s(y, "academic_year_id")), "start_date")
        return yx.localeCompare(yy) || Number(x.semester_number ?? 0) - Number(y.semester_number ?? 0)
      })
    const semesterOptions = orderedSemesters.map((row) => ({
      id: s(row, "id"),
      label: `${s(yearsById.get(s(row, "academic_year_id")), "name")} · ${s(row, "name")}`,
    }))
    const currentIndex = orderedSemesters.findIndex((row) => s(row, "id") === s(enrollmentRow, "semester_id"))
    const suggestedNextSemesterId =
      currentIndex >= 0 && currentIndex + 1 < orderedSemesters.length
        ? s(orderedSemesters[currentIndex + 1], "id")
        : null

    const programId = s(enrollmentRow, "program_id") || s(a, "program_id")
    const yearId = enrollmentRow ? s(enrollmentRow, "academic_year_id") : s(a, "academic_year_id")
    const semesterId = enrollmentRow ? s(enrollmentRow, "semester_id") : s(a, "semester_id")

    const programCodes = new Map<string, string>()
    const programIds = [...new Set(enrollments.map((row) => s(row, "program_id")).filter(Boolean))]
    if (programIds.length) {
      const { data: programRows } = await supabase.from("programs").select("id, code").in("id", programIds)
      for (const row of (programRows ?? []) as Row[]) programCodes.set(s(row, "id"), s(row, "code"))
    }
    const enrollmentHistory = enrollments.map((row) => ({
      id: s(row, "id"),
      programCode: programCodes.get(s(row, "program_id")) ?? "",
      academicYear: s(yearsById.get(s(row, "academic_year_id")), "name"),
      semester: s(semestersById.get(s(row, "semester_id")), "name"),
      status: s(row, "status"),
      date: s(row, "enrollment_date"),
      isCurrent: row === enrollmentRow,
    }))

    const [programRow, yearRow, semesterRow, registeredByRow, docsRes] = await Promise.all([
      byId(supabase, "programs", "code, name, program_type, duration, department_id", programId),
      Promise.resolve(yearsById.get(yearId) ?? null),
      Promise.resolve(semestersById.get(semesterId) ?? null),
      byId(supabase, "profiles", "full_name", s(a, "created_by")),
      a
        ? supabase
            .from("admission_documents")
            .select("id, document_type, file_name, storage_path, mime_type, byte_size, created_at")
            .eq("admission_id", s(a, "id"))
        : Promise.resolve({ data: [] as Row[] }),
    ])
    const departmentRow = await byId(
      supabase,
      "departments",
      "name, faculty_id",
      s(a, "department_id") || s(programRow, "department_id"),
    )
    const facultyRow = await byId(
      supabase,
      "faculties",
      "name",
      s(a, "faculty_id") || s(departmentRow, "faculty_id"),
    )

    // Documents the student uploaded from the student portal (student_documents).
    const { data: portalDocs } = await supabase
      .from("student_documents")
      .select("id, document_type, file_name, storage_path, mime_type, byte_size, created_at")
      .eq("student_id", userId)
    const portalIds = new Set(((portalDocs ?? []) as Row[]).map((row) => s(row, "id")))

    const docRows = [...((docsRes.data ?? []) as Row[]), ...((portalDocs ?? []) as Row[])].sort(
      (x, y) => DOCUMENT_ORDER.indexOf(s(x, "document_type")) - DOCUMENT_ORDER.indexOf(s(y, "document_type")),
    )
    const paths = docRows.map((row) => s(row, "storage_path"))
    const signed = paths.length
      ? await supabase.storage.from(ADMISSION_DOCUMENTS_BUCKET).createSignedUrls(paths, SIGNED_URL_SECONDS)
      : { data: [] as { path: string | null; signedUrl: string }[] }
    const urlByPath = new Map<string, string>()
    for (const item of signed.data ?? []) {
      if (item.path && item.signedUrl) urlByPath.set(item.path, item.signedUrl)
    }
    const documents: StudentDocument[] = docRows.map((row) => ({
      id: s(row, "id"),
      type: s(row, "document_type"),
      label:
        (DOCUMENT_LABELS[s(row, "document_type")] ?? s(row, "document_type")) +
        (portalIds.has(s(row, "id")) ? " · uploaded by student" : ""),
      fileName: s(row, "file_name"),
      mimeType: s(row, "mime_type"),
      byteSize: Number(row.byte_size ?? 0),
      uploadedAt: s(row, "created_at"),
      url: urlByPath.get(s(row, "storage_path")) ?? null,
    }))
    const photo = documents.find((doc) => doc.type === "photo" && doc.mimeType.startsWith("image/"))

    return {
      ok: true,
      profile: {
        userId,
        live: {
          gender: s(lr, "gender"),
          placeOfBirth: s(lr, "place_of_birth"),
          nationality: s(lr, "nationality"),
          nationalId: s(lr, "national_id"),
          maritalStatus: s(lr, "marital_status"),
          whatsappPhone: s(lr, "whatsapp_phone"),
          stateRegion: s(lr, "state_region"),
          city: s(lr, "city"),
          country: s(lr, "country"),
          residentialAddress: s(lr, "residential_address"),
        },
        admission: a
          ? {
              id: s(a, "id"),
              firstName: s(a, "first_name"),
              middleName: s(a, "middle_name"),
              lastName: s(a, "last_name"),
              gender: s(a, "gender"),
              dateOfBirth: s(a, "date_of_birth"),
              placeOfBirth: s(a, "place_of_birth"),
              nationality: s(a, "nationality"),
              nationalId: s(a, "national_id"),
              maritalStatus: s(a, "marital_status"),
              phone: s(a, "phone"),
              whatsappPhone: s(a, "whatsapp_phone"),
              email: s(a, "email"),
              country: s(a, "country"),
              stateRegion: s(a, "state_region"),
              city: s(a, "city"),
              residentialAddress: s(a, "residential_address"),
              selfResponsible: a.self_responsible === true,
              guardian: {
                fullName: s(a, "guardian_full_name"),
                relationship: s(a, "guardian_relationship"),
                phone: s(a, "guardian_phone"),
                altPhone: s(a, "guardian_alt_phone"),
                email: s(a, "guardian_email"),
                occupation: s(a, "guardian_occupation"),
                address: s(a, "guardian_address"),
              },
              emergency: {
                fullName: s(a, "emergency_full_name"),
                relationship: s(a, "emergency_relationship"),
                phone: s(a, "emergency_phone"),
                altPhone: s(a, "emergency_alt_phone"),
                address: s(a, "emergency_address"),
              },
              education: {
                highestLevel: s(a, "highest_education_level"),
                previousSchool: s(a, "previous_school"),
                country: s(a, "previous_school_country"),
                city: s(a, "previous_school_city"),
                qualification: s(a, "qualification_obtained"),
                graduationYear: s(a, "graduation_year"),
              },
              transfer: {
                isTransfer: a.is_transfer === true || s(a, "admission_type") === "transfer",
                previousInstitution: s(a, "transfer_previous_institution"),
                previousProgram: s(a, "transfer_previous_program"),
                previousStudentId: s(a, "transfer_previous_student_id"),
                notes: s(a, "transfer_notes"),
              },
              admissionDate: s(a, "admission_date"),
              admissionType: s(a, "admission_type"),
              studyLevel: s(a, "study_level"),
              registeredAt: s(a, "registered_at"),
              registeredBy: s(registeredByRow, "full_name"),
            }
          : null,
        program: programRow
          ? {
              code: s(programRow, "code"),
              name: s(programRow, "name"),
              type: s(programRow, "program_type"),
              duration: s(programRow, "duration"),
              department: s(departmentRow, "name"),
              faculty: s(facultyRow, "name"),
            }
          : null,
        academicYear: s(yearRow, "name"),
        semester: s(semesterRow, "name"),
        enrollment: enrollmentRow
          ? {
              id: s(enrollmentRow, "id"),
              status: s(enrollmentRow, "status"),
              date: s(enrollmentRow, "enrollment_date"),
              semesterId: s(enrollmentRow, "semester_id"),
            }
          : null,
        enrollmentHistory,
        semesterOptions,
        suggestedNextSemesterId,
        programOptions: ((activeProgramRows ?? []) as Row[]).map((row) => ({
          id: s(row, "id"),
          label: `${s(row, "name")} (${s(row, "code")})`,
        })),
        suggestedProgramId: s(a, "program_id") || null,
        documents,
        photoUrl: photo?.url ?? null,
      },
    }
  } catch {
    return { ok: false, message: "Student record could not be loaded." }
  }
}
