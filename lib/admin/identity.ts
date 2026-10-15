/**
 * Server-only admin identity reads (students / instructors).
 * Call only after requirePortal("admin") / verified admin session.
 * Never import from Client Components.
 */

import { createClient } from "@/lib/supabase/server"
import { createPrivilegedClient } from "@/lib/supabase/admin"
import type { Instructor, InstructorStatus, Student, StudentStatus } from "@/types"

export type AdminIdentityLoadError = {
  ok: false
  message: string
}

export type AdminStudentsLoadResult =
  | { ok: true; students: Student[] }
  | AdminIdentityLoadError

export type AdminInstructorsLoadResult =
  | { ok: true; instructors: Instructor[] }
  | AdminIdentityLoadError

export type AdminStudentLoadResult =
  | { ok: true; student: Student }
  | { ok: false; notFound: true }
  | AdminIdentityLoadError

export type AdminInstructorLoadResult =
  | { ok: true; instructor: Instructor }
  | { ok: false; notFound: true }
  | AdminIdentityLoadError

type ProfileRow = {
  id: string
  full_name: string
  email: string | null
  phone: string | null
  city: string | null
  country: string | null
  date_of_birth: string | null
  status: string
  created_at: string
}

function mapUiStatus(status: string): StudentStatus | InstructorStatus {
  switch (status) {
    case "active":
      return "Active"
    case "suspended":
      return "Suspended"
    case "inactive":
      return "Pending"
    default:
      return "Pending"
  }
}

function formatDate(value: string | null | undefined): string {
  if (!value) return "—"
  const d = value.slice(0, 10)
  return d || "—"
}

function mapStudentRow(
  row: {
    user_id: string
    student_number: string
    admission_date: string | null
    status: string
    profiles: ProfileRow | ProfileRow[] | null
  },
): Student | null {
  const profile = Array.isArray(row.profiles) ? row.profiles[0] : row.profiles
  if (!profile) return null
  const location =
    [profile.city, profile.country].filter(Boolean).join(", ") || undefined
  return {
    id: row.student_number,
    name: profile.full_name,
    email: profile.email ?? "",
    phone: profile.phone ?? "",
    // Enrollment / program not loaded in Phase 4A (identity only).
    programId: "",
    type: "Bachelor",
    enrollment: "Not Enrolled",
    date: formatDate(row.admission_date ?? profile.created_at),
    status: mapUiStatus(row.status || profile.status) as StudentStatus,
    progress: 0,
    location,
    dateOfBirth: profile.date_of_birth
      ? profile.date_of_birth.slice(0, 10)
      : "",
  }
}

function mapInstructorRow(
  row: {
    user_id: string
    instructor_number: string
    specialization: string | null
    bio: string | null
    status: string
    profiles: ProfileRow | ProfileRow[] | null
  },
): Instructor | null {
  const profile = Array.isArray(row.profiles) ? row.profiles[0] : row.profiles
  if (!profile) return null
  const city =
    [profile.city, profile.country].filter(Boolean).join(", ") ||
    profile.city ||
    ""
  return {
    id: row.instructor_number,
    name: profile.full_name,
    email: profile.email ?? "",
    phone: profile.phone ?? "",
    city,
    department: "—",
    title: "Instructor",
    specialization: row.specialization ?? "",
    experience: 0,
    courses: 0,
    students: 0,
    status: mapUiStatus(row.status || profile.status) as InstructorStatus,
    bio: row.bio ?? "",
    dateOfBirth: profile.date_of_birth
      ? profile.date_of_birth.slice(0, 10)
      : "",
  }
}

/**
 * List students via the authenticated admin session (RLS admin SELECT + grants).
 */
export async function listAdminStudents(): Promise<AdminStudentsLoadResult> {
  try {
    const supabase = await createClient()
    const { data, error } = await supabase
      .from("student_profiles")
      .select(
        `
        user_id,
        student_number,
        admission_date,
        status,
        profiles!inner (
          id,
          full_name,
          email,
          phone,
          city,
          country,
          date_of_birth,
          status,
          created_at
        )
      `,
      )
      .order("student_number", { ascending: true })

    if (error) {
      return {
        ok: false,
        message:
          "Student records could not be loaded. Confirm you are signed in as an admin.",
      }
    }

    const students = (data ?? [])
      .map((row) => mapStudentRow(row as never))
      .filter((row): row is Student => row !== null)

    return { ok: true, students }
  } catch {
    return {
      ok: false,
      message: "Student records could not be loaded.",
    }
  }
}

/**
 * Single student by official student_number (route id).
 */
export async function getAdminStudentByNumber(
  studentNumber: string,
): Promise<AdminStudentLoadResult> {
  const normalized = studentNumber.trim().toUpperCase()
  if (!normalized) return { ok: false, notFound: true }

  try {
    const supabase = await createClient()
    const { data, error } = await supabase
      .from("student_profiles")
      .select(
        `
        user_id,
        student_number,
        admission_date,
        status,
        profiles!inner (
          id,
          full_name,
          email,
          phone,
          city,
          country,
          date_of_birth,
          status,
          created_at
        )
      `,
      )
      .eq("student_number", normalized)
      .maybeSingle()

    if (error) {
      return {
        ok: false,
        message: "Student record could not be loaded.",
      }
    }
    if (!data) return { ok: false, notFound: true }

    const student = mapStudentRow(data as never)
    if (!student) return { ok: false, notFound: true }
    return { ok: true, student }
  } catch {
    return { ok: false, message: "Student record could not be loaded." }
  }
}

/**
 * List instructors.
 *
 * Production migrations grant SELECT on student_profiles but not
 * instructor_profiles. After requirePortal("admin"), use the server-only
 * privileged client for instructor reads so we do not add grants/RLS here.
 * Never call this without a prior admin gate.
 */
export async function listAdminInstructors(): Promise<AdminInstructorsLoadResult> {
  try {
    const admin = createPrivilegedClient()
    const { data, error } = await admin
      .from("instructor_profiles")
      .select(
        `
        user_id,
        instructor_number,
        specialization,
        bio,
        status,
        profiles!inner (
          id,
          full_name,
          email,
          phone,
          city,
          country,
          date_of_birth,
          status,
          created_at
        )
      `,
      )
      .order("instructor_number", { ascending: true })

    if (error) {
      return {
        ok: false,
        message:
          "Instructor records could not be loaded. Confirm privileged server access is configured.",
      }
    }

    const instructors = (data ?? [])
      .map((row) => mapInstructorRow(row as never))
      .filter((row): row is Instructor => row !== null)

    return { ok: true, instructors }
  } catch {
    return {
      ok: false,
      message: "Instructor records could not be loaded.",
    }
  }
}

export async function getAdminInstructorByNumber(
  instructorNumber: string,
): Promise<AdminInstructorLoadResult> {
  const normalized = instructorNumber.trim().toUpperCase()
  if (!normalized) return { ok: false, notFound: true }

  try {
    const admin = createPrivilegedClient()
    const { data, error } = await admin
      .from("instructor_profiles")
      .select(
        `
        user_id,
        instructor_number,
        specialization,
        bio,
        status,
        profiles!inner (
          id,
          full_name,
          email,
          phone,
          city,
          country,
          date_of_birth,
          status,
          created_at
        )
      `,
      )
      .eq("instructor_number", normalized)
      .maybeSingle()

    if (error) {
      return {
        ok: false,
        message: "Instructor record could not be loaded.",
      }
    }
    if (!data) return { ok: false, notFound: true }

    const instructor = mapInstructorRow(data as never)
    if (!instructor) return { ok: false, notFound: true }
    return { ok: true, instructor }
  } catch {
    return { ok: false, message: "Instructor record could not be loaded." }
  }
}
