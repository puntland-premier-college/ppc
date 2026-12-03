/**
 * Full admin view of one instructor: registration record (HR intake), live
 * employment details, uploaded documents, and real course assignments.
 * Session client only, so admin RLS decides what is readable.
 */

import type { SupabaseClient } from "@supabase/supabase-js"

import { INSTRUCTOR_DOCUMENTS_BUCKET } from "@/lib/admin/instructor-registration/drafts"
import {
  INSTRUCTOR_DOCUMENT_LABELS,
  INSTRUCTOR_DOCUMENT_TYPES,
} from "@/lib/admin/instructor-registration/types"
import { createClient } from "@/lib/supabase/server"

const SIGNED_URL_SECONDS = 10 * 60

export type InstructorDocument = {
  id: string
  type: string
  label: string
  fileName: string
  mimeType: string
  byteSize: number
  url: string | null
}

export type InstructorCourseAssignment = {
  id: string
  courseCode: string
  courseTitle: string
  semester: string
  program: string
  status: string
}

export type InstructorFullProfile = {
  userId: string
  /** Current values from profiles (kept up to date by Edit Instructor). */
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
  employment: {
    academicTitle: string
    employmentType: string
    faculty: string
    department: string
    startDate: string
    contractEndDate: string
    highestDegree: string
    specialization: string
    bio: string
  }
  /** Null for instructors created before the registration form existed. */
  registration: {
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
    emergency: { fullName: string; relationship: string; phone: string; altPhone: string; address: string }
    qualifications: {
      highestDegree: string
      fieldOfStudy: string
      institution: string
      country: string
      year: string
      otherCertifications: string
      teachingLanguages: string[]
    }
    experience: { years: string; previousEmployer: string; previousPosition: string }
    registeredAt: string
    registeredBy: string
  } | null
  courses: InstructorCourseAssignment[]
  documents: InstructorDocument[]
  photoUrl: string | null
}

export type InstructorProfileResult =
  | { ok: true; profile: InstructorFullProfile }
  | { ok: false; notFound: true }
  | { ok: false; message: string }

type Row = Record<string, unknown>

function s(row: Row | null | undefined, key: string): string {
  const value = row?.[key]
  if (typeof value === "string") return value
  if (typeof value === "number") return String(value)
  return ""
}

function first(value: unknown): Row | null {
  if (Array.isArray(value)) return (value[0] as Row | undefined) ?? null
  return (value as Row | null) ?? null
}

async function nameById(supabase: SupabaseClient, table: string, id: string, column = "name"): Promise<string> {
  if (!id) return ""
  const { data } = await supabase.from(table).select(column).eq("id", id).maybeSingle()
  return s(data as Row | null, column)
}

export async function getAdminInstructorProfile(
  instructorNumber: string,
  createSessionClient: () => Promise<SupabaseClient> = createClient,
): Promise<InstructorProfileResult> {
  const normalized = instructorNumber.trim().toUpperCase()
  if (!normalized) return { ok: false, notFound: true }

  try {
    const supabase = await createSessionClient()
    const { data: ip, error } = await supabase
      .from("instructor_profiles")
      .select("*")
      .eq("instructor_number", normalized)
      .maybeSingle()
    if (error) return { ok: false, message: "Instructor record could not be loaded." }
    if (!ip) return { ok: false, notFound: true }
    const row = ip as Row
    const userId = s(row, "user_id")

    const { data: liveRow } = await supabase
      .from("profiles")
      .select("gender, place_of_birth, nationality, national_id, marital_status, whatsapp_phone, state_region, city, country, residential_address")
      .eq("id", userId)
      .maybeSingle()
    const lr = (liveRow as Row | null) ?? null

    const [regRes, offeringsRes, faculty, department] = await Promise.all([
      supabase
        .from("instructor_admission_records")
        .select("*")
        .eq("instructor_user_id", userId)
        .eq("status", "registered")
        .order("registered_at", { ascending: false })
        .limit(1),
      supabase
        .from("course_offerings")
        .select("id, status, courses(code, title), semesters(name), programs(code)")
        .eq("instructor_id", userId),
      nameById(supabase, "faculties", s(row, "faculty_id")),
      nameById(supabase, "departments", s(row, "department_id")),
    ])
    const r = (((regRes.data ?? []) as Row[])[0]) ?? null

    let documents: InstructorDocument[] = []
    let registeredBy = ""
    if (r) {
      const [docsRes, by] = await Promise.all([
        supabase
          .from("instructor_admission_documents")
          .select("id, document_type, file_name, storage_path, mime_type, byte_size")
          .eq("admission_id", s(r, "id")),
        nameById(supabase, "profiles", s(r, "created_by"), "full_name"),
      ])
      registeredBy = by
      const docRows = ((docsRes.data ?? []) as Row[]).sort(
        (a, b) =>
          INSTRUCTOR_DOCUMENT_TYPES.indexOf(s(a, "document_type") as never) -
          INSTRUCTOR_DOCUMENT_TYPES.indexOf(s(b, "document_type") as never),
      )
      const paths = docRows.map((d) => s(d, "storage_path"))
      const signed = paths.length
        ? await supabase.storage.from(INSTRUCTOR_DOCUMENTS_BUCKET).createSignedUrls(paths, SIGNED_URL_SECONDS)
        : { data: [] as { path: string | null; signedUrl: string }[] }
      const urls = new Map<string, string>()
      for (const item of signed.data ?? []) if (item.path && item.signedUrl) urls.set(item.path, item.signedUrl)
      documents = docRows.map((d) => ({
        id: s(d, "id"),
        type: s(d, "document_type"),
        label:
          INSTRUCTOR_DOCUMENT_LABELS[s(d, "document_type") as keyof typeof INSTRUCTOR_DOCUMENT_LABELS] ??
          s(d, "document_type"),
        fileName: s(d, "file_name"),
        mimeType: s(d, "mime_type"),
        byteSize: Number(d.byte_size ?? 0),
        url: urls.get(s(d, "storage_path")) ?? null,
      }))
    }

    const courses: InstructorCourseAssignment[] = ((offeringsRes.data ?? []) as Row[]).map((o) => ({
      id: s(o, "id"),
      courseCode: s(first(o.courses), "code"),
      courseTitle: s(first(o.courses), "title"),
      semester: s(first(o.semesters), "name"),
      program: s(first(o.programs), "code"),
      status: s(o, "status"),
    }))

    const photo = documents.find((d) => d.type === "photo" && d.mimeType.startsWith("image/"))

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
        employment: {
          academicTitle: s(row, "academic_title"),
          employmentType: s(row, "employment_type"),
          faculty,
          department,
          startDate: s(row, "employment_start_date"),
          contractEndDate: s(row, "contract_end_date"),
          highestDegree: s(row, "highest_degree"),
          specialization: s(row, "specialization"),
          bio: s(row, "bio"),
        },
        registration: r
          ? {
              firstName: s(r, "first_name"),
              middleName: s(r, "middle_name"),
              lastName: s(r, "last_name"),
              gender: s(r, "gender"),
              dateOfBirth: s(r, "date_of_birth"),
              placeOfBirth: s(r, "place_of_birth"),
              nationality: s(r, "nationality"),
              nationalId: s(r, "national_id"),
              maritalStatus: s(r, "marital_status"),
              phone: s(r, "phone"),
              whatsappPhone: s(r, "whatsapp_phone"),
              email: s(r, "email"),
              country: s(r, "country"),
              stateRegion: s(r, "state_region"),
              city: s(r, "city"),
              residentialAddress: s(r, "residential_address"),
              emergency: {
                fullName: s(r, "emergency_full_name"),
                relationship: s(r, "emergency_relationship"),
                phone: s(r, "emergency_phone"),
                altPhone: s(r, "emergency_alt_phone"),
                address: s(r, "emergency_address"),
              },
              qualifications: {
                highestDegree: s(r, "highest_degree"),
                fieldOfStudy: s(r, "field_of_study"),
                institution: s(r, "degree_institution"),
                country: s(r, "degree_country"),
                year: s(r, "degree_year"),
                otherCertifications: s(r, "other_certifications"),
                teachingLanguages: Array.isArray(r.teaching_languages)
                  ? (r.teaching_languages as unknown[]).filter((v): v is string => typeof v === "string")
                  : [],
              },
              experience: {
                years: s(r, "years_experience"),
                previousEmployer: s(r, "previous_employer"),
                previousPosition: s(r, "previous_position"),
              },
              registeredAt: s(r, "registered_at"),
              registeredBy,
            }
          : null,
        courses,
        documents,
        photoUrl: photo?.url ?? null,
      },
    }
  } catch {
    return { ok: false, message: "Instructor record could not be loaded." }
  }
}
