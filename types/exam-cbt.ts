/** Live CBT exam view models for instructor/student portals (Stage 2). */

export type ExamDbStatus =
  | "draft"
  | "scheduled"
  | "open"
  | "closed"
  | "published"
  | "cancelled"

export type ExamDbType = "quiz" | "midterm" | "final" | "assessment"

export type ExamQuestionType =
  | "multiple_choice"
  | "true_false"
  | "short_answer"
  | "essay"

export type ExamAttemptDbStatus =
  | "in_progress"
  | "submitted"
  | "expired"
  | "graded"

export type ExamAnswerGradingStatus =
  | "pending"
  | "auto_graded"
  | "manually_graded"
  | "ungraded"

export type InstructorOfferingOption = {
  id: string
  label: string
  courseCode: string
  courseName: string
}

export type InstructorExamListItem = {
  id: string
  title: string
  courseCode: string
  courseName: string
  courseOfferingId: string
  examType: ExamDbType
  status: ExamDbStatus
  statusLabel: string
  examDate: string | null
  examDateLabel: string
  startTime: string | null
  startTimeLabel: string
  durationMinutes: number | null
  durationLabel: string
  maxScore: number
  questionCount: number
  attemptCount: number
  pendingGradeCount: number
}

export type ExamOptionView = {
  id: string
  label: string
  sortOrder: number
}

export type InstructorQuestionView = {
  id: string
  questionType: ExamQuestionType
  prompt: string
  points: number
  sortOrder: number
  options: ExamOptionView[]
  /** Instructor-only; never sent to student queries. */
  correctOptionId: string | null
  expectedAnswer: string | null
}

export type InstructorExamStats = {
  enrolledCount: number
  startedCount: number
  submittedCount: number
  gradedCount: number
  averageScore: number | null
  highestScore: number | null
  lowestScore: number | null
}

export type InstructorExamDetail = {
  id: string
  title: string
  instructions: string | null
  courseCode: string
  courseName: string
  courseOfferingId: string
  examType: ExamDbType
  status: ExamDbStatus
  statusLabel: string
  examDate: string | null
  examDateIso: string | null
  startTime: string | null
  durationMinutes: number | null
  maxScore: number
  structureLocked: boolean
  questions: InstructorQuestionView[]
  attemptCount: number
  stats: InstructorExamStats
}

export type InstructorAttemptListItem = {
  id: string
  studentId: string
  studentName: string
  studentNumber: string | null
  status: ExamAttemptDbStatus
  statusLabel: string
  startedAt: string
  expiresAt: string
  submittedAt: string | null
  autoScore: number | null
  manualScore: number | null
  finalScore: number | null
}

export type InstructorAnswerReview = {
  id: string
  questionId: string
  questionType: ExamQuestionType
  prompt: string
  points: number
  selectedOptionId: string | null
  selectedOptionLabel: string | null
  textResponse: string | null
  awardedPoints: number | null
  gradingStatus: ExamAnswerGradingStatus
  feedback: string | null
  options: ExamOptionView[]
  correctOptionId: string | null
  expectedAnswer: string | null
}

export type InstructorAttemptDetail = {
  attempt: InstructorAttemptListItem
  examId: string
  examTitle: string
  maxScore: number
  answers: InstructorAnswerReview[]
}

export type StudentExamListItem = {
  id: string
  title: string
  courseCode: string
  courseName: string
  examType: ExamDbType
  status: ExamDbStatus
  statusLabel: string
  examDate: string | null
  examDateLabel: string
  startTime: string | null
  startTimeLabel: string
  durationMinutes: number | null
  durationLabel: string
  maxScore: number
  attemptStatus: ExamAttemptDbStatus | null
  attemptStatusLabel: string | null
  canStart: boolean
  canResume: boolean
}

export type StudentQuestionView = {
  id: string
  questionType: ExamQuestionType
  prompt: string
  points: number
  sortOrder: number
  options: ExamOptionView[]
  /** Saved student response (no keys). */
  selectedOptionId: string | null
  textResponse: string | null
}

export type StudentAttemptView = {
  id: string
  examId: string
  status: ExamAttemptDbStatus
  startedAt: string
  expiresAt: string
  submittedAt: string | null
  autoScore: number | null
  manualScore: number | null
  finalScore: number | null
}

export type StudentExamTakeView = {
  exam: {
    id: string
    title: string
    instructions: string | null
    courseCode: string
    courseName: string
    status: ExamDbStatus
    statusLabel: string
    durationMinutes: number | null
    maxScore: number
    examDateLabel: string
    startTimeLabel: string
  }
  questionCount: number
  attempt: StudentAttemptView | null
  questions: StudentQuestionView[]
  /** When results are visible to the student (published exam_results / graded+published). */
  resultVisible: boolean
  resultScore: number | null
  resultRemarks: string | null
  canStart: boolean
  canResume: boolean
}
