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

export type ExamStatus = 'Upcoming' | 'Ongoing' | 'Completed'

export interface Exam {
  id: string
  title: string
  courseCode: string
  programId: string
  academicYearId: string
  semesterId: string
  date: string
  duration: string
  status: ExamStatus
  students: number
  submitted: number
  graded: number
}

export interface ExamResult {
  examId: string
  studentId: string
  score: string
  grade: string
  status: 'Pending' | 'Graded' | 'Published'
  remarks: string
}

/** A course result in the signed-in student's academic record. */
export interface CourseResult {
  courseCode: string
  period: string
  grade: string
  score: string
  status: 'Passed' | 'In Progress' | 'Pending'
}
