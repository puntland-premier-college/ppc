export interface Assignment {
  id: string
  title: string
  courseCode: string
  students: number
  due: string
  submitted: number
  graded: number
  status: 'Draft' | 'Published' | 'Closed'
}

export interface Submission {
  assignmentId: string
  studentId: string
  date: string
  status: 'Submitted' | 'Graded' | 'Late' | 'Not Submitted'
  score: string
}

export interface PendingGrading {
  assignmentId: string
  courseCode: string
  activity: string
  pending: number
  due: string
}

/** UI labels. DB: draft|scheduled|open|closed|published|cancelled */
export type ExamStatus =
  | 'Draft'
  | 'Scheduled'
  | 'Open'
  | 'Closed'
  | 'Published'
  | 'Cancelled'

/** UI labels. DB: quiz|midterm|final|assessment */
export type ExamType = 'Quiz' | 'Midterm' | 'Final' | 'Assessment'

/** UI labels. DB: draft|published|withheld */
export type ExamResultStatus = 'Draft' | 'Published' | 'Withheld'

export interface Exam {
  id: string
  title: string
  /** courses.code for display */
  courseCode: string
  /** programs.code for display */
  programId: string
  academicYearId: string
  semesterId: string
  date: string
  duration: string
  status: ExamStatus
  /** Eligible students on the course offering (enrolled|completed). */
  students: number
  /** Results rows present (any status). */
  submitted: number
  /** Results with status published. */
  graded: number
  courseOfferingId?: string
  courseName?: string
  programName?: string
  programUuid?: string
  academicYearName?: string
  semesterName?: string
  examType?: ExamType
  examDateIso?: string
  startTime?: string
  durationMinutes?: number | null
  maxScore?: number
  instructions?: string
  resultsPending?: number
}

export interface ExamResult {
  examId: string
  /** Official student number for display/search. */
  studentId: string
  score: string
  grade: string
  status: ExamResultStatus
  remarks: string
  id?: string
  studentUserId?: string
  studentName?: string
  studentEmail?: string
  scoreValue?: number
  maxScore?: number
  /** Percentage of maxScore when both values are finite (0–100). */
  percentage?: number | null
  examTitle?: string
  courseCode?: string
  courseName?: string
  programName?: string
  semesterName?: string
  examDate?: string
}

/** A course result in the signed-in student's academic record. */
export interface CourseResult {
  courseCode: string
  period: string
  grade: string
  score: string
  status: 'Passed' | 'In Progress' | 'Pending'
}
