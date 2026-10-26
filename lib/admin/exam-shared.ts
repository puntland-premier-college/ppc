/**
 * Client-safe exam helpers and types (no next/headers, no Supabase server client).
 * Server reads stay in lib/admin/exams.ts.
 */

import type { ExamResultStatus, ExamStatus, ExamType } from "@/types"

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
  if (!value) return "—"
  const iso = value.slice(0, 10)
  const d = new Date(`${iso}T00:00:00Z`)
  if (Number.isNaN(d.getTime())) return iso
  return d.toLocaleDateString("en-GB", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    timeZone: "UTC",
  })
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
  if (!value) return "—"
  const raw = value.length >= 5 ? value.slice(0, 5) : value
  const [h, m] = raw.split(":").map((part) => Number(part))
  if (!Number.isFinite(h) || !Number.isFinite(m)) return raw
  const suffix = h >= 12 ? "PM" : "AM"
  const hour12 = h % 12 === 0 ? 12 : h % 12
  return `${hour12}:${String(m).padStart(2, "0")} ${suffix}`
}

export function formatExamScore(score: number, maxScore: number): string {
  if (!Number.isFinite(score)) return "—"
  return `${score} / ${maxScore}`
}
