import type {
  AssignmentDbStatus,
  SubmissionDbStatus,
} from "@/types/assignment-live"
import { formatInstantInEat } from "@/lib/timezone/somalia"

export function titleCaseStatus(value: string): string {
  if (!value) return value
  return value
    .split(/[_\s]+/)
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1).toLowerCase())
    .join(" ")
}

/** Format assignment due/available timestamptz in Africa/Mogadishu (EAT). */
export function formatAssignmentDate(iso: string | null | undefined): string {
  return formatInstantInEat(iso, { includeTimezoneLabel: true })
}

export function mapAssignmentStatusLabel(status: AssignmentDbStatus): string {
  return titleCaseStatus(status)
}

export function mapSubmissionStatusLabel(
  status: SubmissionDbStatus | "missing" | "not_submitted",
): string {
  if (status === "not_submitted" || status === "missing") return "Not Submitted"
  if (status === "returned") return "Returned for changes"
  return titleCaseStatus(status)
}

export function studentAssignmentBucket(input: {
  dueDate: string | null
  latestStatus: SubmissionDbStatus | "not_submitted"
  now?: Date
}): "upcoming" | "overdue" | "submitted" | "late" | "graded" | "returned" {
  const now = input.now ?? new Date()
  if (input.latestStatus === "returned") return "returned"
  if (input.latestStatus === "graded") return "graded"
  if (input.latestStatus === "late") return "late"
  if (input.latestStatus === "submitted") return "submitted"
  if (input.dueDate && new Date(input.dueDate).getTime() < now.getTime()) {
    return "overdue"
  }
  return "upcoming"
}
