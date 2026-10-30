'use client'

import { ArrowRight } from 'lucide-react'
import Link from 'next/link'
import { useState, useTransition } from 'react'

import { AssignmentFormModal } from '@/components/instructor/assignments/assignment-form-modal'
import { AssignmentGradeModal } from '@/components/instructor/assignments/assignment-grade-modal'
import { Notice } from '@/components/shared/notice'
import { PageHeader } from '@/components/shared/page-header'
import { StatusBadge } from '@/components/shared/status-badge'
import { createSignedDownloadAction } from '@/lib/assignments/actions'
import { getInitials, toStatusClass } from '@/lib/format'
import type {
  AssignmentDetail,
  InstructorOfferingOption,
  StudentRosterSubmission,
} from '@/types/assignment-live'

export function InstructorAssignmentDetails({
  assignment,
  roster,
  offerings,
}: {
  assignment: AssignmentDetail
  roster: StudentRosterSubmission[]
  offerings: InstructorOfferingOption[]
}) {
  const [modal, setModal] = useState<'form' | 'grade' | null>(null)
  const [reviewRow, setReviewRow] = useState<StudentRosterSubmission | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [pending, startTransition] = useTransition()

  const downloadAttachment = (attachmentId: string) => {
    const formData = new FormData()
    formData.set('kind', 'attachment')
    formData.set('id', attachmentId)
    startTransition(async () => {
      setError(null)
      const result = await createSignedDownloadAction(formData)
      if (!result.ok) {
        setError(result.message)
        return
      }
      if ('signedUrl' in result) {
        window.open(result.signedUrl, '_blank', 'noopener,noreferrer')
      }
    })
  }

  return (
    <>
      <section className="dashboard-content assignment-details-page">
        <Link className="back-course-link" href="/instructor/assignments">
          ← Back to Assignments
        </Link>
        <PageHeader
          className="assignments-header"
          as="header"
          eyebrow={`${assignment.courseCode} · Assignment`}
          title={assignment.title}
          description={`Due ${assignment.dueLabel} · Max ${assignment.maxScore} points`}
        >
          <div className="assignment-detail-actions">
            <button type="button" className="button" onClick={() => setModal('form')}>
              Edit Assignment
            </button>
          </div>
        </PageHeader>

        {error ? <Notice tone="error">{error}</Notice> : null}

        <div className="assignment-overview">
          <div>
            <span>Status</span>
            <strong className={`assignment-status ${toStatusClass(assignment.statusLabel)}`}>
              {assignment.statusLabel}
            </strong>
          </div>
          <div>
            <span>Course</span>
            <strong>
              {assignment.courseCode} — {assignment.courseName}
            </strong>
          </div>
          <div>
            <span>Due date</span>
            <strong>{assignment.dueLabel}</strong>
          </div>
          <div>
            <span>Maximum score</span>
            <strong>{assignment.maxScore} points</strong>
          </div>
        </div>

        <div className="assignment-detail-grid">
          <div>
            <section className="assignment-detail-panel">
              <div className="eyebrow">Assignment overview</div>
              <h2>Instructions</h2>
              <p>{assignment.description || 'No instructions provided.'}</p>
              <div className="requirements">
                <span>{assignment.submissionType.replaceAll('_', ' + ')}</span>
                <span>
                  Late: {assignment.allowLateSubmissions ? 'Allowed' : 'Not allowed'}
                </span>
                <span>
                  Attempts:{' '}
                  {assignment.maxAttempts == null ? 'Unlimited' : assignment.maxAttempts}
                </span>
              </div>
              {assignment.attachments.length > 0 ? (
                <div style={{ marginTop: 12 }}>
                  <strong>Attachments</strong>
                  <ul>
                    {assignment.attachments.map((file) => (
                      <li key={file.id}>
                        {file.fileName}{' '}
                        <button
                          type="button"
                          className="text-link"
                          disabled={pending}
                          onClick={() => downloadAttachment(file.id)}
                        >
                          Download
                        </button>
                      </li>
                    ))}
                  </ul>
                </div>
              ) : null}
            </section>

            <section className="assignment-detail-panel">
              <div className="section-heading">
                <div>
                  <div className="eyebrow">Student submissions</div>
                  <h2>Latest attempts</h2>
                </div>
                <span className="results-count">{roster.length} students</span>
              </div>
              <div className="submission-list">
                {roster.length === 0 ? (
                  <p className="modal-muted">No enrolled students on this offering yet.</p>
                ) : (
                  roster.map((item) => (
                    <div className="submission-row" key={item.studentUserId}>
                      <span className="submission-avatar">
                        {getInitials(item.studentName)}
                      </span>
                      <div>
                        <strong>{item.studentName}</strong>
                        <span>
                          {item.studentNumber ?? item.studentUserId} ·{' '}
                          {item.submittedLabel}
                          {item.attemptNumber != null
                            ? ` · Attempt ${item.attemptNumber}`
                            : ''}
                        </span>
                      </div>
                      <StatusBadge
                        variant="submission-status"
                        status={item.statusLabel}
                      />
                      <b>
                        {item.score == null
                          ? '—'
                          : `${item.score} / ${assignment.maxScore}`}
                      </b>
                      <button
                        type="button"
                        className="text-link"
                        onClick={() => {
                          setReviewRow(item)
                          setModal('grade')
                        }}
                      >
                        Review
                      </button>
                    </div>
                  ))
                )}
              </div>
            </section>
          </div>

          <aside>
            <section className="assignment-detail-panel submission-overview">
              <div className="eyebrow">Submission overview</div>
              <h2>Class progress</h2>
              <div>
                <span>Total students</span>
                <strong>{assignment.studentCount}</strong>
              </div>
              <div>
                <span>Submitted</span>
                <strong>{assignment.submittedCount}</strong>
              </div>
              <div>
                <span>Not submitted</span>
                <strong>
                  {Math.max(assignment.studentCount - assignment.submittedCount, 0)}
                </strong>
              </div>
              <div>
                <span>Graded (latest)</span>
                <strong>{assignment.gradedCount}</strong>
              </div>
              <div>
                <span>Pending grading</span>
                <strong>{assignment.pendingGradeCount}</strong>
              </div>
              <div className="progress">
                <span
                  style={{
                    width: `${
                      assignment.studentCount
                        ? Math.round(
                            (assignment.submittedCount / assignment.studentCount) * 100,
                          )
                        : 0
                    }%`,
                  }}
                />
              </div>
            </section>
            <section className="assignment-detail-panel workflow-card">
              <div className="eyebrow">Workflow</div>
              <h2>Create → Publish → Grade</h2>
              <p>Only the latest attempt can be graded. Older attempts stay visible for history.</p>
              <button type="button" className="text-link" onClick={() => setModal('form')}>
                Edit assignment <ArrowRight />
              </button>
            </section>
          </aside>
        </div>
      </section>

      {modal === 'form' ? (
        <AssignmentFormModal
          mode="edit"
          offerings={offerings}
          assignment={assignment}
          onClose={() => setModal(null)}
        />
      ) : null}

      {modal === 'grade' && reviewRow ? (
        <AssignmentGradeModal
          assignment={assignment}
          row={reviewRow}
          onClose={() => {
            setModal(null)
            setReviewRow(null)
          }}
        />
      ) : null}
    </>
  )
}
