/**
 * Server-only admin Overview dashboard aggregates.
 * Never import from Client Components. Never use service_role.
 *
 * Metrics use only verified tables/status values under existing RLS + grants.
 * Certificates: RLS admin SELECT exists but authenticated has no table GRANT —
 * that metric is marked unavailable until a grants migration is approved.
 * Activity log: no table — section is unavailable.
 */

import { createClient } from "@/lib/supabase/server"
import { mapProgramStatus, mapProgramType } from "@/lib/admin/programs"
import {
  eatGreetingPeriod,
  formatCalendarDate,
  formatEatGreetingDate,
  formatInstantDateInEat,
} from "@/lib/timezone/somalia"
import type { ProgramStatus, ProgramType, StudentStatus } from "@/types"

export type OverviewStat = {
  label: string
  value: string | null
  hint: string
  available: boolean
  href?: string
}

export type EnrollmentMonth = {
  key: string
  label: string
  count: number
}

export type OverviewProgramRow = {
  code: string
  name: string
  type: ProgramType
  status: ProgramStatus
  studentCount: number
  courseCount: number
}

export type OverviewPendingAction = {
  label: string
  count: number | null
  href?: string
  available: boolean
  note?: string
}

export type OverviewRecentStudent = {
  id: string
  name: string
  programLabel: string
  registeredAt: string
  status: StudentStatus
}

export type AdminOverviewResult =
  | {
      ok: true
      generatedAt: string
      greetingDate: string
      greetingLabel: string
      stats: OverviewStat[]
      enrollment: {
        newThisMonth: number
        activeEnrollments: number
        completedEnrollments: number
        pendingEnrollments: number
        months: EnrollmentMonth[]
        rangeLabel: string
      }
      programs: OverviewProgramRow[]
      pendingActions: OverviewPendingAction[]
      recentStudents: OverviewRecentStudent[]
      activity: { available: false; message: string }
      certificatesNote?: string
    }
  | { ok: false; message: string }

function mapUiStatus(status: string): StudentStatus {
  switch (status) {
    case "active":
      return "Active"
    case "suspended":
      return "Suspended"
    case "inactive":
    default:
      return "Pending"
  }
}

function formatCount(n: number): string {
  return n.toLocaleString("en-US")
}

function formatDisplayDate(iso: string | null | undefined): string {
  if (!iso) return "—"
  if (iso.includes("T")) return formatInstantDateInEat(iso)
  return formatCalendarDate(iso)
}

/** Last `count` calendar months ending at `now` (UTC), oldest → newest. */
export function buildMonthBuckets(
  now: Date,
  count = 6,
): Array<{ key: string; label: string }> {
  const months: Array<{ key: string; label: string }> = []
  const year = now.getUTCFullYear()
  const month = now.getUTCMonth()
  for (let i = count - 1; i >= 0; i -= 1) {
    const d = new Date(Date.UTC(year, month - i, 1))
    const key = `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, "0")}`
    const label = d.toLocaleDateString("en-US", {
      month: "short",
      timeZone: "UTC",
    })
    months.push({ key, label })
  }
  return months
}

export function bucketEnrollmentMonths(
  dates: string[],
  buckets: Array<{ key: string; label: string }>,
): EnrollmentMonth[] {
  const counts = new Map(buckets.map((b) => [b.key, 0]))
  for (const raw of dates) {
    const key = raw.slice(0, 7)
    if (counts.has(key)) counts.set(key, (counts.get(key) ?? 0) + 1)
  }
  return buckets.map((b) => ({
    key: b.key,
    label: b.label,
    count: counts.get(b.key) ?? 0,
  }))
}

async function countRows(
  supabase: Awaited<ReturnType<typeof createClient>>,
  table: string,
  filters?: { column: string; value: string },
): Promise<{ count: number | null; error: string | null }> {
  let query = supabase.from(table).select("*", { count: "exact", head: true })
  if (filters) query = query.eq(filters.column, filters.value)
  const { count, error } = await query
  if (error) {
    return { count: null, error: error.message || "Query failed" }
  }
  return { count: count ?? 0, error: null }
}

export async function loadAdminOverview(
  now = new Date(),
): Promise<AdminOverviewResult> {
  try {
    const supabase = await createClient()

    const [
      studentsTotal,
      studentsActive,
      instructorsTotal,
      programsTotal,
      coursesTotal,
      coursesActive,
      enrollmentsPending,
      enrollmentsActive,
      enrollmentsCompleted,
      certificatesIssued,
      instructorsInactive,
      programsResult,
      enrollmentsForChart,
      recentStudentsResult,
      courseOfferingsResult,
    ] = await Promise.all([
      countRows(supabase, "student_profiles"),
      countRows(supabase, "student_profiles", {
        column: "status",
        value: "active",
      }),
      countRows(supabase, "instructor_profiles"),
      countRows(supabase, "programs"),
      countRows(supabase, "courses"),
      countRows(supabase, "courses", { column: "status", value: "active" }),
      countRows(supabase, "enrollments", {
        column: "status",
        value: "pending",
      }),
      countRows(supabase, "enrollments", {
        column: "status",
        value: "active",
      }),
      countRows(supabase, "enrollments", {
        column: "status",
        value: "completed",
      }),
      countRows(supabase, "certificates", {
        column: "status",
        value: "issued",
      }),
      countRows(supabase, "instructor_profiles", {
        column: "status",
        value: "inactive",
      }),
      supabase
        .from("programs")
        .select("id, code, name, program_type, status")
        .order("code", { ascending: true }),
      supabase
        .from("enrollments")
        .select("enrollment_date, created_at, program_id, status"),
      supabase
        .from("student_profiles")
        .select(
          `
          user_id,
          student_number,
          status,
          admission_date,
          created_at,
          profiles!inner (
            full_name,
            created_at
          ),
          enrollments (
            status,
            program_id,
            programs (
              code,
              name
            )
          )
        `,
        )
        .order("created_at", { ascending: false })
        .limit(8),
      supabase.from("course_offerings").select(
        `
          course_id,
          semesters!inner (
            academic_years!inner (
              program_id
            )
          )
        `,
      ),
    ])

    const criticalErrors = [
      studentsTotal.error,
      instructorsTotal.error,
      programsTotal.error,
      coursesTotal.error,
    ].filter(Boolean)
    if (
      criticalErrors.length === 4 ||
      (studentsTotal.count === null &&
        instructorsTotal.count === null &&
        programsTotal.count === null &&
        coursesTotal.count === null)
    ) {
      return {
        ok: false,
        message:
          "Overview metrics could not be loaded. Confirm you are signed in as an admin.",
      }
    }

    const certificatesAvailable = certificatesIssued.error === null
    const certificatesNote = certificatesAvailable
      ? undefined
      : "Certificates Issued is unavailable: authenticated SELECT grant on public.certificates is missing (RLS policy exists)."

    const buckets = buildMonthBuckets(now, 6)
    const enrollmentDates: string[] = []
    let newThisMonth = 0
    const currentKey = buckets[buckets.length - 1]?.key
    const enrollRows =
      (enrollmentsForChart.data as
        | Array<{
            enrollment_date: string | null
            created_at: string
            program_id: string
            status: string
          }>
        | null) ?? []

    if (!enrollmentsForChart.error) {
      for (const row of enrollRows) {
        const raw = row.enrollment_date || row.created_at
        if (!raw) continue
        enrollmentDates.push(raw)
        if (currentKey && raw.slice(0, 7) === currentKey) newThisMonth += 1
      }
    }

    const months = bucketEnrollmentMonths(enrollmentDates, buckets)
    const rangeLabel =
      months.length > 0
        ? `${months[0].label} – ${months[months.length - 1].label} ${now.getUTCFullYear()}`
        : "—"

    const enrollmentByProgram = new Map<string, number>()
    for (const row of enrollRows) {
      if (row.status !== "active" && row.status !== "pending") continue
      enrollmentByProgram.set(
        row.program_id,
        (enrollmentByProgram.get(row.program_id) ?? 0) + 1,
      )
    }

    const courseCountByProgram = new Map<string, number>()
    if (!courseOfferingsResult.error && courseOfferingsResult.data) {
      const seen = new Map<string, Set<string>>()
      for (const row of courseOfferingsResult.data as Array<{
        course_id: string
        semesters:
          | { academic_years: { program_id: string } | { program_id: string }[] }
          | {
              academic_years: { program_id: string } | { program_id: string }[]
            }[]
          | null
      }>) {
        const semester = Array.isArray(row.semesters)
          ? row.semesters[0]
          : row.semesters
        const year = semester
          ? Array.isArray(semester.academic_years)
            ? semester.academic_years[0]
            : semester.academic_years
          : null
        const programId = year?.program_id
        if (!programId || !row.course_id) continue
        let set = seen.get(programId)
        if (!set) {
          set = new Set()
          seen.set(programId, set)
        }
        set.add(row.course_id)
      }
      for (const [programId, set] of seen) {
        courseCountByProgram.set(programId, set.size)
      }
    }

    const programRows =
      !programsResult.error && programsResult.data
        ? (
            programsResult.data as Array<{
              id: string
              code: string
              name: string
              program_type: string
              status: string
            }>
          ).map((row) => ({
            code: row.code,
            name: row.name,
            type: mapProgramType(row.program_type),
            status: mapProgramStatus(row.status),
            studentCount: enrollmentByProgram.get(row.id) ?? 0,
            courseCount: courseCountByProgram.get(row.id) ?? 0,
          }))
        : []

    const recentStudents: OverviewRecentStudent[] = []
    if (!recentStudentsResult.error && recentStudentsResult.data) {
      for (const row of recentStudentsResult.data as Array<{
        student_number: string
        status: string
        admission_date: string | null
        created_at: string
        profiles:
          | { full_name?: string; created_at?: string }
          | { full_name?: string; created_at?: string }[]
          | null
        enrollments:
          | Array<{
              status: string
              programs:
                | { code?: string; name?: string }
                | { code?: string; name?: string }[]
                | null
            }>
          | null
      }>) {
        const profile = Array.isArray(row.profiles)
          ? row.profiles[0]
          : row.profiles
        if (!profile?.full_name) continue
        const enrollments = row.enrollments ?? []
        const preferred =
          enrollments.find((e) => e.status === "active") ||
          enrollments.find((e) => e.status === "pending") ||
          enrollments[0]
        const program = preferred?.programs
          ? Array.isArray(preferred.programs)
            ? preferred.programs[0]
            : preferred.programs
          : null
        recentStudents.push({
          id: row.student_number,
          name: profile.full_name,
          programLabel: program?.name
            ? `${program.name}${program.code ? ` (${program.code})` : ""}`
            : "—",
          registeredAt: formatDisplayDate(
            row.admission_date || row.created_at || profile.created_at,
          ),
          status: mapUiStatus(row.status),
        })
      }
    }

    const stats: OverviewStat[] = [
      {
        label: "Total Students",
        value:
          studentsTotal.count === null
            ? null
            : formatCount(studentsTotal.count),
        hint: "From student profiles",
        available: studentsTotal.count !== null,
        href: "/admin/students",
      },
      {
        label: "Total Instructors",
        value:
          instructorsTotal.count === null
            ? null
            : formatCount(instructorsTotal.count),
        hint: "From instructor profiles",
        available: instructorsTotal.count !== null,
        href: "/admin/instructors",
      },
      {
        label: "Total Programs",
        value:
          programsTotal.count === null
            ? null
            : formatCount(programsTotal.count),
        hint: "All program records",
        available: programsTotal.count !== null,
        href: "/admin/programs",
      },
      {
        label: "Total Courses",
        value:
          coursesTotal.count === null ? null : formatCount(coursesTotal.count),
        hint: "Course catalog",
        available: coursesTotal.count !== null,
        href: "/admin/courses",
      },
      {
        label: "Active Students",
        value:
          studentsActive.count === null
            ? null
            : formatCount(studentsActive.count),
        hint: "Status = active",
        available: studentsActive.count !== null,
        href: "/admin/students",
      },
      {
        label: "Active Courses",
        value:
          coursesActive.count === null
            ? null
            : formatCount(coursesActive.count),
        hint: "Status = active",
        available: coursesActive.count !== null,
        href: "/admin/courses",
      },
      {
        label: "Pending Applications",
        value:
          enrollmentsPending.count === null
            ? null
            : formatCount(enrollmentsPending.count),
        hint: "Enrollments with status pending",
        available: enrollmentsPending.count !== null,
        href: "/admin/enrollments",
      },
      {
        label: "Certificates Issued",
        value:
          certificatesAvailable && certificatesIssued.count !== null
            ? formatCount(certificatesIssued.count)
            : null,
        hint: certificatesAvailable
          ? "Status = issued"
          : "Unavailable (missing table grant)",
        available: certificatesAvailable,
      },
    ]

    const pendingActions: OverviewPendingAction[] = [
      {
        label: "Pending student enrollments",
        count: enrollmentsPending.count,
        href: "/admin/enrollments",
        available: enrollmentsPending.count !== null,
        note:
          enrollmentsPending.count === null
            ? "Could not load enrollments"
            : undefined,
      },
      {
        label: "Inactive instructor accounts",
        count: instructorsInactive.count,
        href: "/admin/instructors",
        available: instructorsInactive.count !== null,
        note:
          "There is no separate instructor-approval workflow; inactive status is shown.",
      },
      {
        label: "Courses awaiting approval",
        count: null,
        available: false,
        note: "Courses have no pending/approval status in the schema.",
      },
      {
        label: "Certificates awaiting review",
        count: null,
        available: false,
        note: "Certificates only support issued|revoked; no review queue exists.",
      },
    ]

    const period = eatGreetingPeriod(now)
    const greetingLabel =
      period === "morning"
        ? "Good morning"
        : period === "afternoon"
          ? "Good afternoon"
          : "Good evening"

    return {
      ok: true,
      generatedAt: now.toISOString(),
      greetingDate: formatEatGreetingDate(now),
      greetingLabel,
      stats,
      enrollment: {
        newThisMonth,
        activeEnrollments: enrollmentsActive.count ?? 0,
        completedEnrollments: enrollmentsCompleted.count ?? 0,
        pendingEnrollments: enrollmentsPending.count ?? 0,
        months,
        rangeLabel,
      },
      programs: programRows,
      pendingActions,
      recentStudents,
      activity: {
        available: false,
        message:
          "No activity log table is available. Recent events cannot be shown without inventing records.",
      },
      certificatesNote,
    }
  } catch {
    return {
      ok: false,
      message: "Overview could not be loaded.",
    }
  }
}
