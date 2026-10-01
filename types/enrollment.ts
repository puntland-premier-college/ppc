import type { ProgramCategory } from './academic'

export type EnrollmentStatus = 'Pending' | 'Active' | 'Completed' | 'Rejected'

export interface Enrollment {
  id: string
  student: string
  studentId: string
  email: string
  program: string
  type: ProgramCategory
  /** Empty for short courses, which use modules instead of years. */
  year: string
  semester: string
  date: string
  status: EnrollmentStatus
}
