import type {
  ExamAttemptDbStatus,
  ExamDbStatus,
  ExamDbType,
  ExamQuestionType,
} from "@/types/exam-cbt"
import {
  formatCalendarDate,
  formatInstantInEat,
  formatWallClockTime,
  toDateInputValue as toEatDateInput,
  toTimeInputValue as toEatTimeInput,
} from "@/lib/timezone/somalia"

const EXAM_STATUS_LABELS: Record<ExamDbStatus, string> = {
  draft: "Draft",
  scheduled: "Scheduled",
  open: "Open",
  closed: "Closed",
  published: "Published",
  cancelled: "Cancelled",
}

const ATTEMPT_STATUS_LABELS: Record<ExamAttemptDbStatus, string> = {
  in_progress: "In progress",
  submitted: "Submitted",
  expired: "Expired",
  graded: "Graded",
}

const EXAM_TYPE_LABELS: Record<ExamDbType, string> = {
  quiz: "Quiz",
  midterm: "Midterm",
  final: "Final",
  assessment: "Assessment",
}

const QUESTION_TYPE_LABELS: Record<ExamQuestionType, string> = {
  multiple_choice: "Multiple choice",
  true_false: "True / False",
  short_answer: "Short answer",
  essay: "Essay",
}

export function formatExamStatus(status: string): string {
  return EXAM_STATUS_LABELS[status as ExamDbStatus] ?? status
}

export function formatAttemptStatus(status: string): string {
  return ATTEMPT_STATUS_LABELS[status as ExamAttemptDbStatus] ?? status
}

export function formatExamType(type: string): string {
  return EXAM_TYPE_LABELS[type as ExamDbType] ?? type
}

export function formatQuestionType(type: string): string {
  return QUESTION_TYPE_LABELS[type as ExamQuestionType] ?? type
}

/** Format YYYY-MM-DD exam_date for display (calendar date, no TZ shift). */
export function formatExamDate(date: string | null | undefined): string {
  return formatCalendarDate(date)
}

/** Format TIME (HH:MM or HH:MM:SS) for display with EAT hint. */
export function formatExamStartTime(time: string | null | undefined): string {
  return formatWallClockTime(time)
}

/** Format attempt/server timestamptz in Africa/Mogadishu. */
export function formatExamInstant(iso: string | null | undefined): string {
  return formatInstantInEat(iso, { includeTimezoneLabel: true })
}

export function formatDurationMinutes(
  minutes: number | null | undefined
): string {
  if (minutes == null || !Number.isFinite(minutes)) return "—"
  if (minutes < 60) return `${minutes} min`
  const h = Math.floor(minutes / 60)
  const m = minutes % 60
  if (m === 0) return `${h}h`
  return `${h}h ${m}m`
}

export function parseTimeInput(value: string): string | null {
  const trimmed = value.trim()
  if (!trimmed) return null
  const match = /^(\d{1,2}):(\d{2})(?::(\d{2}))?$/.exec(trimmed)
  if (!match) return null
  const h = Number(match[1])
  const m = Number(match[2])
  const s = Number(match[3] ?? "0")
  if (h > 23 || m > 59 || s > 59) return null
  return `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`
}

export function toDateInputValue(isoDate: string | null | undefined): string {
  return toEatDateInput(isoDate)
}

export function toTimeInputValue(time: string | null | undefined): string {
  return toEatTimeInput(time)
}

export function isObjectiveQuestionType(type: ExamQuestionType): boolean {
  return type === "multiple_choice" || type === "true_false"
}

export function isManualQuestionType(type: ExamQuestionType): boolean {
  return type === "short_answer" || type === "essay"
}
