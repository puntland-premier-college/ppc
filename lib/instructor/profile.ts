/**
 * Server-only signed-in instructor profile reads (session client + RLS).
 * Never import from Client Components. Never fall back to mock data.
 */

import { cache } from "react"

import { displayInitials } from "@/lib/auth/roles"
import { listInstructorCourses } from "@/lib/instructor/courses"
import { listInstructorStudents } from "@/lib/instructor/students"
import { createClient } from "@/lib/supabase/server"
import type { InstructorPortalProfile } from "@/types"

export type InstructorProfileLoadResult =
  | { ok: true; profile: InstructorPortalProfile }
  | { ok: false; message: string }

function firstObj<T>(value: T | T[] | null | undefined): T | null {
  if (!value) return null
  return Array.isArray(value) ? (value[0] ?? null) : value
}

function asRecord(value: unknown): Record<string, unknown> | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null
  return value as Record<string, unknown>
}

function mapStatusLabel(status: string): string {
  switch (status) {
    case "active":
      return "Active"
    case "suspended":
      return "Suspended"
    case "inactive":
      return "Inactive"
    default:
      return status || "—"
  }
}

async function finalizeProfile(
  row: Record<string, unknown>,
): Promise<InstructorProfileLoadResult> {
  const profile = asRecord(firstObj(row.profiles))
  if (!profile) {
    return { ok: false, message: "Your instructor profile could not be loaded." }
  }

  const name = String(profile.full_name ?? "").trim()
  const city = profile.city ? String(profile.city) : ""
  const country = profile.country ? String(profile.country) : ""
  const location = [city, country].filter(Boolean).join(", ")

  const [coursesResult, studentsResult] = await Promise.all([
    listInstructorCourses(),
    listInstructorStudents(),
  ])

  const courses = coursesResult.ok ? coursesResult.courses : []
  const activeCourses = courses.filter((course) => course.status === "Active").length
  const totalStudents = studentsResult.ok
    ? studentsResult.stats.totalStudents
    : courses.reduce((sum, course) => sum + course.students, 0)

  return {
    ok: true,
    profile: {
      userId: String(row.user_id ?? profile.id ?? ""),
      id: String(row.instructor_number ?? ""),
      name: name || "Instructor",
      initials: displayInitials(name || "Instructor"),
      email: profile.email ? String(profile.email) : "",
      phone: profile.phone ? String(profile.phone) : "",
      dateOfBirth: profile.date_of_birth
        ? String(profile.date_of_birth).slice(0, 10)
        : "",
      city,
      country,
      location: location || "—",
      specialization: row.specialization ? String(row.specialization) : "",
      bio: row.bio ? String(row.bio) : "",
      statusLabel: mapStatusLabel(String(row.status || profile.status || "active")),
      assignedCourses: courses.length,
      activeCourses,
      totalStudents,
    },
  }
}

const PROFILE_SELECT = `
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
    status
  )
`

/** Deduped per request for nested Suspense slots. */
export const getInstructorPortalProfile = cache(
  async (): Promise<InstructorProfileLoadResult> => {
    try {
      const supabase = await createClient()
      const { data: claimsData, error: claimsError } = await supabase.auth.getClaims()
      const userId = claimsData?.claims?.sub
      if (claimsError || !userId || typeof userId !== "string") {
        return {
          ok: false,
          message:
            "Your profile could not be loaded. Confirm you are signed in as an instructor.",
        }
      }

      const { data, error } = await supabase
        .from("instructor_profiles")
        .select(PROFILE_SELECT)
        .eq("user_id", userId)
        .maybeSingle()

      if (error || !data) {
        return {
          ok: false,
          message:
            "Your instructor profile could not be loaded. Confirm your account has an instructor profile record.",
        }
      }

      return finalizeProfile(data as Record<string, unknown>)
    } catch {
      return { ok: false, message: "Your instructor profile could not be loaded." }
    }
  },
)
