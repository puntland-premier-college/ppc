/** Live Assignment V1 view models (UUID-backed; not mock ASG-* display ids). */

export type AssignmentDbStatus = "draft" | "published" | "closed" | "archived"
export type SubmissionDbType = "file" | "text" | "file_and_text"
export type SubmissionDbStatus =
  | "draft"
  | "submitted"
  | "graded"
  | "returned"
  | "late"
  | "missing"

export type AssignmentAttachmentView = {
  id: string
  fileName: string
  fileType: string
  fileSize: number
  createdAt: string
}

export type SubmissionFileView = {
  id: string
  fileName: string
  fileType: string
  fileSize: number
  createdAt: string
}

export type FeedbackFileView = SubmissionFileView

export type AssignmentListItem = {
  id: string
  title: string
  description: string | null
  courseOfferingId: string
  courseCode: string
  courseName: string
  status: AssignmentDbStatus
  statusLabel: string
  submissionType: SubmissionDbType
  maxScore: number
  dueDate: string | null
  dueLabel: string
  availableFrom: string | null
  allowLateSubmissions: boolean
  maxAttempts: number | null
  studentCount: number
  submittedCount: number
  gradedCount: number
  pendingGradeCount: number
}

export type AssignmentDetail = AssignmentListItem & {
  createdBy: string
  attachments: AssignmentAttachmentView[]
}

export type StudentRosterSubmission = {
  studentUserId: string
  studentName: string
  studentNumber: string | null
  latestSubmissionId: string | null
  attemptNumber: number | null
  status: SubmissionDbStatus | "missing"
  statusLabel: string
  submittedAt: string | null
  submittedLabel: string
  score: number | null
  feedback: string | null
  isLate: boolean
  files: SubmissionFileView[]
  feedbackFiles: FeedbackFileView[]
  textContent: string | null
  gradedLabel: string | null
}

export type StudentAssignmentListItem = {
  id: string
  title: string
  courseCode: string
  courseName: string
  dueDate: string | null
  dueLabel: string
  maxScore: number
  allowLateSubmissions: boolean
  maxAttempts: number | null
  attemptCount: number
  remainingAttempts: number | null
  latestStatus: SubmissionDbStatus | "not_submitted"
  latestStatusLabel: string
  latestScore: number | null
  bucket: "upcoming" | "overdue" | "submitted" | "late" | "graded" | "returned"
}

export type StudentAssignmentDetail = StudentAssignmentListItem & {
  description: string | null
  submissionType: SubmissionDbType
  availableFrom: string | null
  availableFromLabel: string
  attachments: AssignmentAttachmentView[]
  attempts: Array<{
    id: string
    attemptNumber: number
    status: SubmissionDbStatus
    statusLabel: string
    submittedAt: string | null
    submittedLabel: string
    score: number | null
    feedback: string | null
    textContent: string | null
    files: SubmissionFileView[]
    feedbackFiles: FeedbackFileView[]
    gradedLabel: string | null
    isLatest: boolean
  }>
  canSubmit: boolean
  cannotSubmitReason: string | null
}

export type InstructorOfferingOption = {
  id: string
  label: string
  courseCode: string
}
