import type { ProgramCategory, ProgramType } from './academic'
import type { Accent } from './common'

export type StudentStatus = 'Active' | 'Pending' | 'Suspended' | 'Completed'

export interface Student {
  id: string
  name: string
  email: string
  phone: string
  programId: string
  type: ProgramCategory
  enrollment: 'Enrolled' | 'Not Enrolled'
  /** Registration date. */
  date: string
  status: StudentStatus
  progress: number
  /** Present when loaded from identity tables (admin). "City, Country". */
  location?: string
  /** Present when loaded from identity tables (admin). ISO date or empty. */
  dateOfBirth?: string
}

/** The signed-in student shown in the student portal. */
export interface StudentProfile {
  id: string
  name: string
  initials: string
  email: string
  phone: string
  dateOfBirth: string
  location: string
  programId: string
  department: string
  academicYear: string
}

/** A program the signed-in student is enrolled in. */
export interface StudentProgram {
  /** Catalog program code when the enrollment maps to one; otherwise a display-only key. */
  programId: string
  title: string
  type: ProgramType
  /** Short label shown on dashboard cards, e.g. "BBA · Year 1". */
  label: string
  level: string
  progress: number
  courses: number
  status: 'In progress' | 'Completed'
  next: string
  accent: Accent
}

/** A student as listed in an instructor's course roster. */
export interface RosterStudent {
  id: string
  courseCode: string
  programId: string
  progress: number
  assignments: string
  activity: string
  status: 'Active' | 'Inactive'
}
