/** One student row on the instructor Students roster (live course enrollment). */
export interface InstructorRosterStudent {
  /** student_profiles.student_number — used in routes. */
  id: string
  /** student_profiles.user_id */
  userId: string
  name: string
  courseCode: string
  courseName: string
  programId: string
  programName: string
  /** Lesson progress is not instructor-readable under current RLS. */
  progress: number | null
  /** Assignment completion summary when available; otherwise "—". */
  assignments: string
  /** Last activity label when available; otherwise "—". */
  activity: string
  status: 'Active' | 'Inactive'
  courseEnrollmentId: string
  offeringId: string
}

export interface InstructorRosterStats {
  totalStudents: number
  activeStudents: number
  /** Null when progress is not available for any roster row. */
  averageProgress: number | null
  /** Students marked Inactive (proxy until live risk signals exist). */
  atRiskStudents: number
}

/** Successful roster load with zero rows — distinct from query failure. */
export type InstructorRosterEmptyReason = 'no_offerings' | 'no_enrollments'
