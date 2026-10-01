export interface Assignment {
  id: string
  title: string
  course: string
  students: number
  due: string
  submitted: number
  graded: number
  status: 'Draft' | 'Published' | 'Closed'
}

export interface Submission {
  studentId: string
  name: string
  date: string
  status: 'Submitted' | 'Graded' | 'Late' | 'Not Submitted'
  score: string
}

export interface PendingGrading {
  assignmentId: string
  course: string
  activity: string
  pending: number
  due: string
}

export type ExamStatus = 'Upcoming' | 'Ongoing' | 'Completed'

export interface Exam {
  id: string
  title: string
  course: string
  code: string
  program: string
  year: string
  semester: string
  date: string
  duration: string
  status: ExamStatus
  students: number
  submitted: number
  graded: number
}

export interface ExamResult {
  studentId: string
  student: string
  program: string
  course: string
  exam: string
  score: string
  grade: string
  status: 'Pending' | 'Graded' | 'Published'
}

/** A course result in the signed-in student's academic record. */
export interface CourseResult {
  code: string
  name: string
  period: string
  grade: string
  score: string
  status: 'Passed' | 'In Progress' | 'Pending'
}
