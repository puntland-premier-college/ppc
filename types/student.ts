import type { ProgramCategory, ProgramType } from './academic'
import type { Accent } from './common'

export type StudentStatus = 'Active' | 'Pending' | 'Suspended' | 'Completed' | 'Archived'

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

/** A program the signed-in student is enrolled in (legacy mock shape). */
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

/**
 * Live student enrollment card for My Programs / Dashboard.
 * Progress and continue destinations are null when the schema/UI cannot support them safely.
 */
export interface StudentEnrollmentProgram {
  enrollmentId: string
  /** public.programs.id when visible under RLS; otherwise null. */
  programUuid: string | null
  /** Catalog code when the program row is visible. */
  programCode: string | null
  title: string
  typeLabel: string
  /** Short meta line, e.g. "BCS · Year 1" or enrollment date. */
  label: string
  /** Academic placement line when year/semester are visible. */
  level: string
  /** Course enrollment count for this program enrollment (0 is valid). */
  courseCount: number
  /** DB enrollment status. */
  enrollmentStatus: 'pending' | 'active' | 'suspended' | 'completed' | 'withdrawn' | 'cancelled'
  /** UI filter bucket for the existing tabs. */
  filterStatus: 'In progress' | 'Completed' | 'Other'
  /** Human-readable enrollment status. */
  statusLabel: string
  /** Overall learning progress when reliably available; otherwise null. */
  progressPercent: number | null
  /** Next lesson/course focus when known; otherwise null. */
  nextFocus: string | null
  /** Authorized continue URL when a student learning route exists; otherwise null. */
  continueHref: string | null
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
