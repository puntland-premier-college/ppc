import type { ProgramCategory } from './academic'

/** UI labels. DB uses pending|active|suspended|completed|withdrawn|cancelled. */
export type EnrollmentStatus =
  | 'Pending'
  | 'Active'
  | 'Completed'
  | 'Rejected'
  | 'Suspended'
  | 'Withdrawn'

export interface Enrollment {
  id: string
  /** Official student number (PPC-YYYY-nnn) for display and search. */
  studentId: string
  programId: string
  /** Empty for short courses, which use modules instead of years. */
  academicYearId: string
  semesterId: string
  date: string
  status: EnrollmentStatus
  /** Denormalized category for filters; always matches the related program. */
  type: ProgramCategory
  /** student_profiles.user_id (FK target). */
  studentUserId?: string
  studentName?: string
  studentEmail?: string
  /** programs.id (UUID). */
  programUuid?: string
  programName?: string
  academicYearName?: string
  semesterName?: string
  /** ISO YYYY-MM-DD from enrollment_date. */
  enrollmentDateIso?: string
}
