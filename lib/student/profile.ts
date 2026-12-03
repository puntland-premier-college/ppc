/**
 * Signed-in student's own profile (session client + RLS). Never falls back to mock data.
 */

import { getPortalSession } from "@/lib/auth/access"
import { createClient } from "@/lib/supabase/server"

type Row = Record<string, unknown>
const s = (row: Row | null | undefined, key: string) =>
  row && row[key] != null ? String(row[key]) : ""
const one = (v: unknown): Row | null => (Array.isArray(v) ? ((v[0] as Row) ?? null) : ((v as Row) ?? null))

export type StudentOwnProfile = {
  name: string
  initials: string
  email: string
  studentNumber: string
  accountStatus: string
  admissionDate: string
  personal: {
    gender: string
    dateOfBirth: string
    placeOfBirth: string
    nationality: string
    phone: string
    whatsappPhone: string
    location: string
    address: string
  }
  program: {
    name: string
    code: string
    department: string
    academicYear: string
    semester: string
    enrollmentStatus: string
    enrolledOn: string
  } | null
  guardian: { name: string; relationship: string; phone: string } | null
  selfResponsible: boolean
  emergency: { name: string; relationship: string; phone: string } | null
}

export async function getStudentOwnProfile(): Promise<
  { ok: true; profile: StudentOwnProfile } | { ok: false; message: string }
> {
  const session = await getPortalSession()
  if (!session || !session.roles.includes("student")) {
    return { ok: false, message: "Sign in as a student to see your profile." }
  }
  try {
    const sb = await createClient()
    const uid = session.userId
    const [{ data: p }, { data: sp }, { data: enr }, { data: adm }] = await Promise.all([
      sb
        .from("profiles")
        .select("full_name, email, phone, whatsapp_phone, gender, date_of_birth, place_of_birth, nationality, city, state_region, country, residential_address")
        .eq("id", uid)
        .maybeSingle(),
      sb.from("student_profiles").select("student_number, status, admission_date").eq("user_id", uid).maybeSingle(),
      sb
        .from("enrollments")
        .select("status, enrollment_date, created_at, programs ( code, name, departments ( name ) ), academic_years ( name ), semesters ( name )")
        .eq("student_id", uid)
        .order("created_at", { ascending: false }),
      sb
        .from("admission_records")
        .select("self_responsible, guardian_full_name, guardian_relationship, guardian_phone, emergency_full_name, emergency_relationship, emergency_phone, registered_at")
        .eq("student_user_id", uid)
        .eq("status", "registered")
        .order("registered_at", { ascending: false })
        .limit(1),
    ])
    if (!sp) return { ok: false, message: "Your student record could not be found." }

    const rows = (enr ?? []) as Row[]
    // Current placement: the newest active/pending enrollment, else the newest one.
    const current = rows.find((r) => ["active", "pending"].includes(s(r, "status"))) ?? rows[0] ?? null
    const program = one(current?.programs)
    const a = ((adm ?? [])[0] as Row | undefined) ?? null
    const profile = (p as Row | null) ?? null

    return {
      ok: true,
      profile: {
        name: s(profile, "full_name") || session.displayName,
        initials: session.initials,
        email: s(profile, "email") || session.email || "",
        studentNumber: s(sp as Row, "student_number"),
        accountStatus: s(sp as Row, "status"),
        admissionDate: s(sp as Row, "admission_date"),
        personal: {
          gender: s(profile, "gender"),
          dateOfBirth: s(profile, "date_of_birth"),
          placeOfBirth: s(profile, "place_of_birth"),
          nationality: s(profile, "nationality"),
          phone: s(profile, "phone"),
          whatsappPhone: s(profile, "whatsapp_phone"),
          location: [s(profile, "city"), s(profile, "state_region"), s(profile, "country")].filter(Boolean).join(", "),
          address: s(profile, "residential_address"),
        },
        program: current
          ? {
              name: s(program, "name"),
              code: s(program, "code"),
              department: s(one(program?.departments), "name"),
              academicYear: s(one(current.academic_years), "name"),
              semester: s(one(current.semesters), "name"),
              enrollmentStatus: s(current, "status"),
              enrolledOn: s(current, "enrollment_date") || s(current, "created_at").slice(0, 10),
            }
          : null,
        selfResponsible: Boolean(a?.self_responsible),
        guardian:
          a && !a.self_responsible && s(a, "guardian_full_name")
            ? { name: s(a, "guardian_full_name"), relationship: s(a, "guardian_relationship"), phone: s(a, "guardian_phone") }
            : null,
        emergency: a && s(a, "emergency_full_name")
          ? { name: s(a, "emergency_full_name"), relationship: s(a, "emergency_relationship"), phone: s(a, "emergency_phone") }
          : null,
      },
    }
  } catch {
    return { ok: false, message: "Your profile could not be loaded. Please try again." }
  }
}
