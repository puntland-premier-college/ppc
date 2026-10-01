import { toStatusClass } from '@/lib/format'

type StatusVariant =
  | 'student-status'
  | 'assignment-status'
  | 'submission-status'
  | 'attendance-status'
  | 'result-status'
  | 'course-status'
  | 'lesson-status'
  | 'live-status'

export function StatusBadge({ status, variant = 'student-status' }: { status: string; variant?: StatusVariant }) {
  return <span className={`${variant} ${toStatusClass(status)}`}>{status}</span>
}
