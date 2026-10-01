import type { ProgramCategory, ProgramType } from './academic'
import type { Accent } from './common'

export type StudentStatus = 'Active' | 'Pending' | 'Suspended' | 'Completed'

export interface Student {
  id: string
  name: string
  email: string
  phone: string
  program: string
  type: ProgramCategory
  enrollment: 'Enrolled' | 'Not Enrolled'
  /** Registration date. */
  date: string
  status: StudentStatus
  progress: number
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
  program: string
  department: string
  academicYear: string
}

/** A program the signed-in student is enrolled in. */
export interface StudentProgram {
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
  name: string
  course: string
  program: string
  progress: number
  assignments: string
  activity: string
  status: 'Active' | 'Inactive'
}
