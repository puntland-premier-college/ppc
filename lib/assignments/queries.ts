/**
 * Server-only Assignment V1 reads (session client + RLS).
 * Never import from Client Components. Never fall back to mock assessments.
 */

import { cache } from "react"

import {
  formatAssignmentDate,
  mapAssignmentStatusLabel,
  mapSubmissionStatusLabel,
  studentAssignmentBucket,
} from "@/lib/assignments/format"
import { createClient } from "@/lib/supabase/server"
import type {
  AssignmentAttachmentView,
  AssignmentDbStatus,
  AssignmentDetail,
  AssignmentListItem,
  InstructorOfferingOption,
  StudentAssignmentDetail,
  StudentAssignmentListItem,
  StudentRosterSubmission,
  SubmissionDbStatus,
  SubmissionDbType,
  SubmissionFileView,
} from "@/types/assignment-live"

function firstObj<T>(value: T | T[] | null | undefined): T | null {
  if (!value) return null
  return Array.isArray(value) ? (value[0] ?? null) : value
}

function asRecord(value: unknown): Record<string, unknown> | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null
  return value as Record<string, unknown>
}

function mapAttachment(row: Record<string, unknown>): AssignmentAttachmentView {
  return {
    id: String(row.id),
    fileName: String(row.file_name ?? ""),
    fileType: String(row.file_type ?? ""),
    fileSize: Number(row.file_size ?? 0),
    createdAt: String(row.created_at ?? ""),
  }
}

function mapSubmissionFile(row: Record<string, unknown>): SubmissionFileView {
  return {
    id: String(row.id),
    fileName: String(row.file_name ?? ""),
    fileType: String(row.file_type ?? ""),
    fileSize: Number(row.file_size ?? 0),
    createdAt: String(row.created_at ?? ""),
  }
}

function courseFromOffering(offering: Record<string, unknown> | null): {
  code: string
  name: string
} {
  const course = asRecord(firstObj(offering?.courses))
  return {
    code: course?.code ? String(course.code) : "—",
    name: course?.title ? String(course.title) : "Course",
  }
}

async function countEnrolledStudents(
  offeringIds: string[],
): Promise<Map<string, number>> {
  const map = new Map<string, number>()
  if (offeringIds.length === 0) return map
  const supabase = await createClient()
  const { data, error } = await supabase
    .from("course_enrollments")
    .select("course_offering_id")
    .in("course_offering_id", offeringIds)
    .in("status", ["enrolled", "completed"])
  if (error || !data) return map
  for (const row of data) {
    const id = String(row.course_offering_id)
    map.set(id, (map.get(id) ?? 0) + 1)
  }
  return map
}

async function submissionStats(
  assignmentIds: string[],
): Promise<Map<string, { submitted: number; graded: number }>> {
  const map = new Map<string, { submitted: number; graded: number }>()
  if (assignmentIds.length === 0) return map
  const supabase = await createClient()
  const { data, error } = await supabase
    .from("submissions")
    .select("assignment_id, student_id, status, attempt_number")
    .in("assignment_id", assignmentIds)
  if (error || !data) return map

  type Agg = {
    latestByStudent: Map<string, { attempt: number; status: string }>
  }
  const byAssignment = new Map<string, Agg>()

  for (const row of data) {
    const assignmentId = String(row.assignment_id)
    const studentId = String(row.student_id)
    const attempt = Number(row.attempt_number ?? 0)
    const status = String(row.status)
    let agg = byAssignment.get(assignmentId)
    if (!agg) {
      agg = { latestByStudent: new Map() }
      byAssignment.set(assignmentId, agg)
    }
    const prev = agg.latestByStudent.get(studentId)
    if (!prev || attempt > prev.attempt) {
      agg.latestByStudent.set(studentId, { attempt, status })
    }
  }

  for (const [assignmentId, agg] of byAssignment) {
    let submitted = 0
    let graded = 0
    for (const entry of agg.latestByStudent.values()) {
      if (entry.status !== "missing" && entry.status !== "draft") submitted += 1
      if (entry.status === "graded" || entry.status === "returned") graded += 1
    }
    map.set(assignmentId, { submitted, graded })
  }
  return map
}

function mapListItem(
  row: Record<string, unknown>,
  studentCount: number,
  stats: { submitted: number; graded: number },
): AssignmentListItem {
  const offering = asRecord(firstObj(row.course_offerings))
  const course = courseFromOffering(offering)
  const status = String(row.status ?? "draft") as AssignmentDbStatus
  const dueDate = row.due_date ? String(row.due_date) : null
  return {
    id: String(row.id),
    title: String(row.title ?? ""),
    description: row.description == null ? null : String(row.description),
    courseOfferingId: String(row.course_offering_id),
    courseCode: course.code,
    courseName: course.name,
    status,
    statusLabel: mapAssignmentStatusLabel(status),
    submissionType: String(row.submission_type ?? "text") as SubmissionDbType,
    maxScore: Number(row.max_score ?? 0),
    dueDate,
    dueLabel: formatAssignmentDate(dueDate),
    availableFrom: row.available_from ? String(row.available_from) : null,
    allowLateSubmissions: Boolean(row.allow_late_submissions),
    maxAttempts:
      row.max_attempts == null ? null : Number(row.max_attempts),
    studentCount,
    submittedCount: stats.submitted,
    gradedCount: stats.graded,
    pendingGradeCount: Math.max(stats.submitted - stats.graded, 0),
  }
}

export const listInstructorAssignments = cache(
  async (): Promise<
    | { ok: true; items: AssignmentListItem[] }
    | { ok: false; message: string }
  > => {
    try {
      const supabase = await createClient()
      const { data, error } = await supabase
        .from("assignments")
        .select(
          `
          id, title, description, course_offering_id, status, submission_type,
          max_score, due_date, available_from, allow_late_submissions, max_attempts,
          created_by, created_at,
          course_offerings ( id, courses ( code, title ) )
        `,
        )
        .order("due_date", { ascending: true, nullsFirst: false })

      if (error) {
        return {
          ok: false,
          message:
            "Assignments could not be loaded. Confirm you are signed in as an instructor.",
        }
      }

      const rows = (data ?? []) as Record<string, unknown>[]
      const offeringIds = [
        ...new Set(rows.map((r) => String(r.course_offering_id))),
      ]
      const assignmentIds = rows.map((r) => String(r.id))
      const [enrolled, stats] = await Promise.all([
        countEnrolledStudents(offeringIds),
        submissionStats(assignmentIds),
      ])

      const items = rows.map((row) => {
        const offeringId = String(row.course_offering_id)
        return mapListItem(
          row,
          enrolled.get(offeringId) ?? 0,
          stats.get(String(row.id)) ?? { submitted: 0, graded: 0 },
        )
      })
      return { ok: true, items }
    } catch {
      return { ok: false, message: "Assignments could not be loaded." }
    }
  },
)

export const listInstructorOfferingOptions = cache(
  async (): Promise<InstructorOfferingOption[]> => {
    try {
      const supabase = await createClient()
      const { data, error } = await supabase
        .from("course_offerings")
        .select("id, status, courses ( code, title )")
        .in("status", ["planned", "active"])
        .order("created_at", { ascending: false })
      if (error || !data) return []
      return data
        .map((row) => {
          const course = courseFromOffering(row as Record<string, unknown>)
          return {
            id: String(row.id),
            courseCode: course.code,
            label: `${course.code} — ${course.name}`,
          }
        })
        .filter((o) => o.courseCode !== "—")
    } catch {
      return []
    }
  },
)

export const getInstructorAssignmentDetail = cache(
  async (
    assignmentId: string,
  ): Promise<
    | { ok: true; assignment: AssignmentDetail; roster: StudentRosterSubmission[] }
    | { ok: false; notFound: true }
    | { ok: false; message: string }
  > => {
    try {
      const supabase = await createClient()
      const { data, error } = await supabase
        .from("assignments")
        .select(
          `
          id, title, description, course_offering_id, status, submission_type,
          max_score, due_date, available_from, allow_late_submissions, max_attempts,
          created_by,
          course_offerings ( id, courses ( code, title ) ),
          assignment_attachments ( id, file_name, file_type, file_size, created_at )
        `,
        )
        .eq("id", assignmentId)
        .maybeSingle()

      if (error) {
        return { ok: false, message: "Assignment could not be loaded." }
      }
      if (!data) return { ok: false, notFound: true }

      const row = data as Record<string, unknown>
      const offeringId = String(row.course_offering_id)
      const [enrolled, stats] = await Promise.all([
        countEnrolledStudents([offeringId]),
        submissionStats([assignmentId]),
      ])
      const base = mapListItem(
        row,
        enrolled.get(offeringId) ?? 0,
        stats.get(assignmentId) ?? { submitted: 0, graded: 0 },
      )
      const attachmentsRaw = Array.isArray(row.assignment_attachments)
        ? row.assignment_attachments
        : []
      const assignment: AssignmentDetail = {
        ...base,
        createdBy: String(row.created_by),
        attachments: attachmentsRaw.map((a) =>
          mapAttachment(a as Record<string, unknown>),
        ),
      }

      const roster = await loadAssignmentRoster(assignmentId, offeringId)
      return { ok: true, assignment, roster }
    } catch {
      return { ok: false, message: "Assignment could not be loaded." }
    }
  },
)

async function loadAssignmentRoster(
  assignmentId: string,
  offeringId: string,
): Promise<StudentRosterSubmission[]> {
  const supabase = await createClient()
  const { data: enrollments } = await supabase
    .from("course_enrollments")
    .select(
      `
      id, status,
      enrollments (
        student_id,
        student_profiles (
          student_number,
          profiles ( full_name )
        )
      )
    `,
    )
    .eq("course_offering_id", offeringId)
    .in("status", ["enrolled", "completed"])

  const { data: submissions } = await supabase
    .from("submissions")
    .select(
      `
      id, student_id, attempt_number, status, submitted_at, score, feedback,
      text_content, graded_at,
      submission_files ( id, file_name, file_type, file_size, created_at ),
      submission_feedback_files ( id, file_name, file_type, file_size, created_at )
    `,
    )
    .eq("assignment_id", assignmentId)

  const latestByStudent = new Map<string, Record<string, unknown>>()
  for (const row of submissions ?? []) {
    const studentId = String(row.student_id)
    const prev = latestByStudent.get(studentId)
    const attempt = Number(row.attempt_number ?? 0)
    if (!prev || attempt > Number(prev.attempt_number ?? 0)) {
      latestByStudent.set(studentId, row as Record<string, unknown>)
    }
  }

  const roster: StudentRosterSubmission[] = []
  for (const enrollment of enrollments ?? []) {
    const enr = asRecord(firstObj((enrollment as Record<string, unknown>).enrollments))
    const studentId = enr?.student_id ? String(enr.student_id) : ""
    if (!studentId) continue
    const sp = asRecord(firstObj(enr?.student_profiles))
    const profile = asRecord(firstObj(sp?.profiles))
    const latest = latestByStudent.get(studentId)
    const status = (latest
      ? String(latest.status)
      : "missing") as SubmissionDbStatus | "missing"
    const filesRaw = Array.isArray(latest?.submission_files)
      ? latest.submission_files
      : []
    roster.push({
      studentUserId: studentId,
      studentName: profile?.full_name
        ? String(profile.full_name)
        : "Student",
      studentNumber: sp?.student_number ? String(sp.student_number) : null,
      latestSubmissionId: latest ? String(latest.id) : null,
      attemptNumber: latest ? Number(latest.attempt_number) : null,
      status,
      statusLabel: mapSubmissionStatusLabel(status),
      submittedAt: latest?.submitted_at ? String(latest.submitted_at) : null,
      submittedLabel: formatAssignmentDate(
        latest?.submitted_at ? String(latest.submitted_at) : null,
      ),
      score: latest?.score == null ? null : Number(latest.score),
      feedback: latest?.feedback == null ? null : String(latest.feedback),
      isLate: status === "late",
      textContent:
        latest?.text_content == null ? null : String(latest.text_content),
      files: filesRaw.map((f) => mapSubmissionFile(f as Record<string, unknown>)),
      feedbackFiles: (Array.isArray(latest?.submission_feedback_files)
        ? latest.submission_feedback_files
        : []
      ).map((f) => mapSubmissionFile(f as Record<string, unknown>)),
      gradedLabel: latest?.graded_at ? formatAssignmentDate(String(latest.graded_at)) : null,
    })
  }

  roster.sort((a, b) => a.studentName.localeCompare(b.studentName))
  return roster
}

export const listStudentAssignments = cache(
  async (): Promise<
    | { ok: true; items: StudentAssignmentListItem[] }
    | { ok: false; message: string }
  > => {
    try {
      const supabase = await createClient()
      const { data, error } = await supabase
        .from("assignments")
        .select(
          `
          id, title, course_offering_id, status, max_score, due_date,
          allow_late_submissions, max_attempts, submission_type,
          course_offerings ( id, courses ( code, title ) )
        `,
        )
        .eq("status", "published")
        .order("due_date", { ascending: true, nullsFirst: false })

      if (error) {
        return {
          ok: false,
          message: "Assignments could not be loaded.",
        }
      }

      const { data: claimsData } = await supabase.auth.getClaims()
      const userId =
        typeof claimsData?.claims?.sub === "string"
          ? claimsData.claims.sub
          : null
      const assignmentIds = (data ?? []).map((r) => String(r.id))
      const ownByAssignment = new Map<string, Record<string, unknown>[]>()
      if (userId && assignmentIds.length > 0) {
        const { data: mine } = await supabase
          .from("submissions")
          .select("id, assignment_id, attempt_number, status, score, submitted_at")
          .eq("student_id", userId)
          .in("assignment_id", assignmentIds)
        for (const row of mine ?? []) {
          const aid = String(row.assignment_id)
          const list = ownByAssignment.get(aid) ?? []
          list.push(row as Record<string, unknown>)
          ownByAssignment.set(aid, list)
        }
      }

      const items: StudentAssignmentListItem[] = (data ?? []).map((row) => {
        const offering = asRecord(
          firstObj((row as Record<string, unknown>).course_offerings),
        )
        const course = courseFromOffering(offering)
        const attempts = ownByAssignment.get(String(row.id)) ?? []
        attempts.sort(
          (a, b) => Number(b.attempt_number ?? 0) - Number(a.attempt_number ?? 0),
        )
        const latest = attempts[0]
        const latestStatus = (latest
          ? String(latest.status)
          : "not_submitted") as SubmissionDbStatus | "not_submitted"
        const maxAttempts =
          row.max_attempts == null ? null : Number(row.max_attempts)
        const dueDate = row.due_date ? String(row.due_date) : null
        return {
          id: String(row.id),
          title: String(row.title ?? ""),
          courseCode: course.code,
          courseName: course.name,
          dueDate,
          dueLabel: formatAssignmentDate(dueDate),
          maxScore: Number(row.max_score ?? 0),
          allowLateSubmissions: Boolean(row.allow_late_submissions),
          maxAttempts,
          attemptCount: attempts.length,
          remainingAttempts:
            maxAttempts == null
              ? null
              : Math.max(maxAttempts - attempts.length, 0),
          latestStatus,
          latestStatusLabel: mapSubmissionStatusLabel(latestStatus),
          latestScore: latest?.score == null ? null : Number(latest.score),
          bucket: studentAssignmentBucket({ dueDate, latestStatus }),
        }
      })
      return { ok: true, items }
    } catch {
      return { ok: false, message: "Assignments could not be loaded." }
    }
  },
)

export const getStudentAssignmentDetail = cache(
  async (
    assignmentId: string,
  ): Promise<
    | { ok: true; assignment: StudentAssignmentDetail }
    | { ok: false; notFound: true }
    | { ok: false; message: string }
  > => {
    try {
      const supabase = await createClient()
      const { data, error } = await supabase
        .from("assignments")
        .select(
          `
          id, title, description, course_offering_id, status, submission_type,
          max_score, due_date, available_from, allow_late_submissions, max_attempts,
          course_offerings ( id, courses ( code, title ) ),
          assignment_attachments ( id, file_name, file_type, file_size, created_at )
        `,
        )
        .eq("id", assignmentId)
        .eq("status", "published")
        .maybeSingle()

      if (error) return { ok: false, message: "Assignment could not be loaded." }
      if (!data) return { ok: false, notFound: true }

      const { data: claimsData } = await supabase.auth.getClaims()
      const userId =
        typeof claimsData?.claims?.sub === "string"
          ? claimsData.claims.sub
          : null

      const { data: attemptsRaw } = userId
        ? await supabase
            .from("submissions")
            .select(
              `
              id, attempt_number, status, submitted_at, score, feedback, text_content, graded_at,
              submission_files ( id, file_name, file_type, file_size, created_at ),
              submission_feedback_files ( id, file_name, file_type, file_size, created_at )
            `,
            )
            .eq("assignment_id", assignmentId)
            .eq("student_id", userId)
            .order("attempt_number", { ascending: false })
        : { data: [] }

      const attemptsSorted = [...(attemptsRaw ?? [])]
      const latest = attemptsSorted[0]
      const latestStatus = (latest
        ? String(latest.status)
        : "not_submitted") as SubmissionDbStatus | "not_submitted"
      const maxAttempts =
        data.max_attempts == null ? null : Number(data.max_attempts)
      const attemptCount = attemptsSorted.length
      const remaining =
        maxAttempts == null ? null : Math.max(maxAttempts - attemptCount, 0)
      const dueDate = data.due_date ? String(data.due_date) : null
      const availableFrom = data.available_from
        ? String(data.available_from)
        : null
      const now = Date.now()
      const returned = latestStatus === "returned"
      let canSubmit = true
      let cannotSubmitReason: string | null = null
      if (availableFrom && new Date(availableFrom).getTime() > now) {
        canSubmit = false
        cannotSubmitReason = "This assignment is not available yet."
      } else if (returned) {
        // Work sent back for changes can always be submitted again.
      } else if (
        dueDate &&
        new Date(dueDate).getTime() < now &&
        !data.allow_late_submissions
      ) {
        canSubmit = false
        cannotSubmitReason = "The due date has passed and late submissions are closed."
      } else if (remaining === 0) {
        canSubmit = false
        cannotSubmitReason = "You have used all allowed attempts."
      }

      const offering = asRecord(
        firstObj((data as Record<string, unknown>).course_offerings),
      )
      const course = courseFromOffering(offering)
      const attachmentsRaw = Array.isArray(data.assignment_attachments)
        ? data.assignment_attachments
        : []

      const assignment: StudentAssignmentDetail = {
        id: String(data.id),
        title: String(data.title ?? ""),
        courseCode: course.code,
        courseName: course.name,
        dueDate,
        dueLabel: formatAssignmentDate(dueDate),
        maxScore: Number(data.max_score ?? 0),
        allowLateSubmissions: Boolean(data.allow_late_submissions),
        maxAttempts,
        attemptCount,
        remainingAttempts: remaining,
        latestStatus,
        latestStatusLabel: mapSubmissionStatusLabel(latestStatus),
        latestScore: latest?.score == null ? null : Number(latest.score),
        bucket: studentAssignmentBucket({ dueDate, latestStatus }),
        description: data.description == null ? null : String(data.description),
        submissionType: String(data.submission_type) as SubmissionDbType,
        availableFrom,
        availableFromLabel: formatAssignmentDate(availableFrom),
        attachments: attachmentsRaw.map((a) =>
          mapAttachment(a as Record<string, unknown>),
        ),
        attempts: attemptsSorted.map((row, index) => {
          const status = String(row.status) as SubmissionDbStatus
          const filesRaw = Array.isArray(row.submission_files)
            ? row.submission_files
            : []
          return {
            id: String(row.id),
            attemptNumber: Number(row.attempt_number),
            status,
            statusLabel: mapSubmissionStatusLabel(status),
            submittedAt: row.submitted_at ? String(row.submitted_at) : null,
            submittedLabel: formatAssignmentDate(
              row.submitted_at ? String(row.submitted_at) : null,
            ),
            score: row.score == null ? null : Number(row.score),
            feedback: row.feedback == null ? null : String(row.feedback),
            textContent:
              row.text_content == null ? null : String(row.text_content),
            files: filesRaw.map((f) =>
              mapSubmissionFile(f as Record<string, unknown>),
            ),
            feedbackFiles: (Array.isArray(row.submission_feedback_files)
              ? row.submission_feedback_files
              : []
            ).map((f) => mapSubmissionFile(f as Record<string, unknown>)),
            gradedLabel: row.graded_at ? formatAssignmentDate(String(row.graded_at)) : null,
            isLatest: index === 0,
          }
        }),
        canSubmit,
        cannotSubmitReason,
      }
      return { ok: true, assignment }
    } catch {
      return { ok: false, message: "Assignment could not be loaded." }
    }
  },
)
