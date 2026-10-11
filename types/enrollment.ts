import type { ProgramCategory } from './academic'

export type EnrollmentStatus = 'Pending' | 'Active' | 'Completed' | 'Rejected'

export interface Enrollment {
  id: string
  studentId: string
  programId: string
  /** Empty for short courses, which use modules instead of years. */
  academicYearId: string
  semesterId: string
  date: string
  status: EnrollmentStatus
  /** Denormalized category for filters; always matches the related program. */
  type: ProgramCategory
}
