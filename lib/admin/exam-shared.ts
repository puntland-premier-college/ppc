/**
 * Client-safe exam helpers and types (no next/headers, no Supabase server client).
 * Server reads stay in lib/admin/exams.ts.
 */

import type { ExamResultStatus, ExamStatus, ExamType } from "@/types"
import { formatCalendarDate, formatWallClockTime } from "@/lib/timezone/somalia"

export type ExamResultAggregate = {
  averageScore: number | null
  highestScore: number | null
  lowestScore: number | null
  published: number
  draft: number
  withheld: number
  pendingEligible: number
}

export type ExamFormOptions = {
  offerings: Array<{
    id: string
    label: string
    courseCode: string
    courseName: string
    programId: string
    programCode: string
    programName: string
    academicYearId: string
    academicYearName: string
    semesterId: string
    semesterName: string
    status: string
  }>
}

export type EligibleExamStudent = {
  userId: string
  number: string
  name: string
  email: string
}

export const EMPTY_EXAM_FORM_OPTIONS: ExamFormOptions = { offerings: [] }

export const EMPTY_RESULT_STATS: ExamResultAggregate = {
  averageScore: null,
  highestScore: null,
  lowestScore: null,
  published: 0,
  draft: 0,
  withheld: 0,
  pendingEligible: 0,
}

export function mapExamStatus(db: string): ExamStatus {
  switch (db) {
    case "scheduled":
      return "Scheduled"
    case "open":
      return "Open"
    case "closed":
      return "Closed"
    case "published":
      return "Published"
    case "cancelled":
      return "Cancelled"
    case "draft":
    default:
      return "Draft"
  }
}

export function toDbExamStatus(
  ui: string,
):
  | "draft"
  | "scheduled"
  | "open"
  | "closed"
  | "published"
  | "cancelled"
  | null {
  const n = ui.trim().toLowerCase()
  if (n === "draft") return "draft"
  if (n === "scheduled" || n === "upcoming") return "scheduled"
  if (n === "open" || n === "ongoing" || n === "active") return "open"
  if (n === "closed" || n === "completed") return "closed"
  if (n === "published") return "published"
  if (n === "cancelled") return "cancelled"
  return null
}

export function mapExamType(db: string): ExamType {
  switch (db) {
    case "midterm":
      return "Midterm"
    case "final":
      return "Final"
    case "assessment":
      return "Assessment"
    case "quiz":
    default:
      return "Quiz"
  }
}

export function toDbExamType(
  ui: string,
): "quiz" | "midterm" | "final" | "assessment" | null {
  const n = ui.trim().toLowerCase()
  if (n === "quiz") return "quiz"
  if (n === "midterm") return "midterm"
  if (n === "final" || n === "final exam") return "final"
  if (n === "assessment") return "assessment"
  return null
}

export function mapResultStatus(db: string): ExamResultStatus {
  switch (db) {
    case "published":
      return "Published"
    case "withheld":
      return "Withheld"
    case "draft":
    default:
      return "Draft"
  }
}

export function toDbResultStatus(
  ui: string,
): "draft" | "published" | "withheld" | null {
  const n = ui.trim().toLowerCase()
  if (n === "draft" || n === "pending" || n === "graded") return "draft"
  if (n === "published") return "published"
  if (n === "withheld") return "withheld"
  return null
}

export function formatExamDate(value: string | null | undefined): string {
  return formatCalendarDate(value)
}

export function formatDuration(minutes: number | null | undefined): string {
  if (minutes == null || !Number.isFinite(minutes) || minutes <= 0) return "—"
  if (minutes % 60 === 0) {
    const hours = minutes / 60
    return hours === 1 ? "1 Hour" : `${hours} Hours`
  }
  return `${minutes} Minutes`
}

export function formatStartTime(value: string | null | undefined): string {
  return formatWallClockTime(value)
}

export function formatExamScore(score: number, maxScore: number): string {
  if (!Number.isFinite(score)) return "—"
  return `${score} / ${maxScore}`
}
