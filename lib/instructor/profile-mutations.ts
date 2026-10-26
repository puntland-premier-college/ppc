/**
 * Server-only signed-in instructor profile updates (session client + RLS).
 * Updates own profiles + instructor_profiles rows only.
 */

import type { SupabaseClient } from "@supabase/supabase-js"

import { getPortalSession, type PortalSession } from "@/lib/auth/access"
import { parseCityCountry } from "@/lib/provisioning/admin-actions"
import { createClient } from "@/lib/supabase/server"

export type InstructorProfileUpdateCode =
  | "forbidden"
  | "validation"
  | "db_error"

export type InstructorProfileUpdateResult =
  | { ok: true; message: string }
  | { ok: false; code: InstructorProfileUpdateCode; message: string }

type SessionLoader = () => Promise<PortalSession | null>

export type InstructorProfileUpdateDeps = {
  loadSession?: SessionLoader
  createSessionClient?: () => Promise<SupabaseClient>
}

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/

function str(formData: FormData, key: string): string {
  const value = formData.get(key)
  return typeof value === "string" ? value : ""
}

function trimOrNull(value: string): string | null {
  const t = value.trim()
  return t.length === 0 ? null : t
}

function validateDate(raw: string): string | null | undefined {
  const t = raw.trim()
  if (!t) return null
  if (!DATE_RE.test(t)) return undefined
  const d = new Date(`${t}T00:00:00Z`)
  if (Number.isNaN(d.getTime())) return undefined
  if (d.toISOString().slice(0, 10) !== t) return undefined
  return t
}

async function authorizeInstructor(
  loadSession: SessionLoader,
): Promise<
  | { ok: true; userId: string }
  | { ok: false; code: "forbidden"; message: string }
> {
  const session = await loadSession()
  if (!session) {
    return { ok: false, code: "forbidden", message: "Authentication required." }
  }
  if (!session.roles.includes("instructor")) {
    return {
      ok: false,
      code: "forbidden",
      message: "Instructor access required.",
    }
  }
  return { ok: true, userId: session.userId }
}

export async function runUpdateInstructorOwnProfile(
  formData: FormData,
  deps: InstructorProfileUpdateDeps = {},
): Promise<InstructorProfileUpdateResult> {
  const loadSession = deps.loadSession ?? getPortalSession
  const authz = await authorizeInstructor(loadSession)
  if (!authz.ok) {
    return { ok: false, code: authz.code, message: authz.message }
  }

  const fullName = str(formData, "fullName").trim()
  const phone = trimOrNull(str(formData, "phone"))
  const { city, country } = parseCityCountry(str(formData, "cityCountry"))
  const dateOfBirth = validateDate(str(formData, "dateOfBirth"))
  const specialization = trimOrNull(str(formData, "specialization"))
  const bio = trimOrNull(str(formData, "bio"))

  if (fullName.length < 2) {
    return {
      ok: false,
      code: "validation",
      message: "Please enter your full name.",
    }
  }
  if (dateOfBirth === undefined) {
    return {
      ok: false,
      code: "validation",
      message: "Date of birth must be a valid YYYY-MM-DD value.",
    }
  }

  try {
    const supabase = deps.createSessionClient
      ? await deps.createSessionClient()
      : await createClient()

    const { error: profileError } = await supabase
      .from("profiles")
      .update({
        full_name: fullName,
        phone,
        city: city ?? null,
        country: country ?? "Somalia",
        date_of_birth: dateOfBirth,
      })
      .eq("id", authz.userId)

    if (profileError) {
      return {
        ok: false,
        code: "db_error",
        message: "Your personal details could not be saved. Please try again.",
      }
    }

    const { error: instructorError } = await supabase
      .from("instructor_profiles")
      .update({
        specialization,
        bio,
      })
      .eq("user_id", authz.userId)

    if (instructorError) {
      return {
        ok: false,
        code: "db_error",
        message:
          "Personal details were saved, but professional details could not be updated. Please try again.",
      }
    }

    return { ok: true, message: "Profile updated successfully." }
  } catch {
    return {
      ok: false,
      code: "db_error",
      message: "Your profile could not be saved.",
    }
  }
}
