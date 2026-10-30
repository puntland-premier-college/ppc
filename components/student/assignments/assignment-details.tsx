'use client'

import { FileText } from 'lucide-react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { useState, useTransition, type FormEvent } from 'react'

import { Notice } from '@/components/shared/notice'
import { PageHeader } from '@/components/shared/page-header'
import { StatusBadge } from '@/components/shared/status-badge'
import {
  createSignedDownloadAction,
  createStudentSubmissionAction,
} from '@/lib/assignments/actions'
import type { StudentAssignmentDetail } from '@/types/assignment-live'

export function StudentAssignmentDetails({
  assignment,
}: {
  assignment: StudentAssignmentDetail
}) {
  const router = useRouter()
  const [pending, startTransition] = useTransition()
  const [error, setError] = useState<string | null>(null)
  const [success, setSuccess] = useState<string | null>(null)

  const latest = assignment.attempts.find((a) => a.isLatest) ?? null
  const showPendingGrade =
    latest &&
    latest.status !== 'graded' &&
    latest.status !== 'returned' &&
    latest.score == null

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

  const downloadSubmissionFile = (fileId: string) => {
    const formData = new FormData()
    formData.set('kind', 'submission_file')
    formData.set('id', fileId)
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

  const onSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (!assignment.canSubmit || pending) return
    const form = event.currentTarget
    const formData = new FormData(form)
    formData.set('assignmentId', assignment.id)
    startTransition(async () => {
      setError(null)
      setSuccess(null)
      const result = await createStudentSubmissionAction(formData)
      if (!result.ok) {
        setError(result.message)
        return
      }
      setSuccess(result.message)
      form.reset()
      router.refresh()
    })
  }

  const needsText =
    assignment.submissionType === 'text' ||
    assignment.submissionType === 'file_and_text'
  const needsFile =
    assignment.submissionType === 'file' ||
    assignment.submissionType === 'file_and_text'

  return (
    <section className="dashboard-content assignment-details-page">
      <Link className="back-course-link" href="/student/assignments">
        ← Back to Assignments
      </Link>
      <PageHeader
        className="assignments-header"
        as="header"
        eyebrow={`${assignment.courseCode} · Assignment`}
        title={assignment.title}
        description={`Due ${assignment.dueLabel} · Max ${assignment.maxScore} points`}
      />

      {error ? <Notice tone="error">{error}</Notice> : null}
      {success ? <Notice tone="success">{success}</Notice> : null}

      <div className="assignment-overview">
        <div>
          <span>Status</span>
          <strong>
            <StatusBadge
              variant="submission-status"
              status={assignment.latestStatusLabel}
            />
          </strong>
        </div>
        <div>
          <span>Course</span>
          <strong>
            {assignment.courseCode} — {assignment.courseName}
          </strong>
        </div>
        <div>
          <span>Available from</span>
          <strong>{assignment.availableFromLabel}</strong>
        </div>
        <div>
          <span>Attempts</span>
          <strong>
            {assignment.attemptCount}
            {assignment.maxAttempts == null
              ? ' (unlimited)'
              : ` / ${assignment.maxAttempts} (${assignment.remainingAttempts ?? 0} left)`}
          </strong>
        </div>
      </div>

      <div className="assignment-detail-grid">
        <div>
          <section className="assignment-detail-panel">
            <div className="eyebrow">Instructions</div>
            <h2>Assignment details</h2>
            <p>{assignment.description || 'No instructions provided.'}</p>
            <div className="requirements">
              <span>{assignment.submissionType.replaceAll('_', ' + ')}</span>
              <span>
                Late submissions:{' '}
                {assignment.allowLateSubmissions ? 'Allowed' : 'Not allowed'}
              </span>
            </div>
            {assignment.attachments.length > 0 ? (
              <div style={{ marginTop: 12 }}>
                <strong>Instructor attachments</strong>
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
            <div className="eyebrow">Submit</div>
            <h2>New attempt</h2>
            {!assignment.canSubmit ? (
              <Notice tone="error">
                {assignment.cannotSubmitReason ?? 'Submissions are closed.'}
              </Notice>
            ) : (
              <form className="course-form-grid" onSubmit={onSubmit}>
                {needsText ? (
                  <label className="full-field">
                    Written response
                    <textarea name="textContent" rows={6} required={needsText} />
                  </label>
                ) : null}
                {needsFile ? (
                  <label className="full-field">
                    Files
                    <input
                      type="file"
                      name="files"
                      multiple
                      required={needsFile}
                    />
                  </label>
                ) : null}
                <div className="modal-actions full-field">
                  <button type="submit" className="button" disabled={pending}>
                    {pending ? 'Submitting…' : 'Submit attempt'}
                  </button>
                </div>
              </form>
            )}
          </section>

          <section className="assignment-detail-panel">
            <div className="eyebrow">History</div>
            <h2>Your attempts</h2>
            {assignment.attempts.length === 0 ? (
              <p className="modal-muted">No attempts yet.</p>
            ) : (
              <div className="submission-list">
                {assignment.attempts.map((attempt) => (
                  <div className="submission-row" key={attempt.id}>
                    <span className="submission-avatar">
                      <FileText />
                    </span>
                    <div>
                      <strong>
                        Attempt {attempt.attemptNumber}
                        {attempt.isLatest ? ' (latest)' : ''}
                      </strong>
                      <span>{attempt.submittedLabel}</span>
                      {attempt.textContent ? (
                        <p style={{ marginTop: 6 }}>{attempt.textContent}</p>
                      ) : null}
                      {attempt.files.map((file) => (
                        <div key={file.id}>
                          {file.fileName}{' '}
                          <button
                            type="button"
                            className="text-link"
                            disabled={pending}
                            onClick={() => downloadSubmissionFile(file.id)}
                          >
                            Download
                          </button>
                        </div>
                      ))}
                      {attempt.feedback ? (
                        <p style={{ marginTop: 6 }}>
                          <strong>Feedback:</strong> {attempt.feedback}
                          {!attempt.isLatest ? ' (prior attempt)' : ''}
                        </p>
                      ) : null}
                    </div>
                    <StatusBadge
                      variant="submission-status"
                      status={attempt.statusLabel}
                    />
                    <b>
                      {attempt.isLatest
                        ? showPendingGrade
                          ? 'Pending'
                          : attempt.score == null
                            ? '—'
                            : `${attempt.score} / ${assignment.maxScore}`
                        : attempt.score == null
                          ? '—'
                          : `${attempt.score} / ${assignment.maxScore}`}
                    </b>
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>

        <aside>
          <section className="assignment-detail-panel submission-overview">
            <div className="eyebrow">Latest grade</div>
            <h2>
              {showPendingGrade
                ? 'Pending'
                : latest?.score != null
                  ? `${latest.score} / ${assignment.maxScore}`
                  : '—'}
            </h2>
            <p className="modal-muted">
              Only the latest attempt counts as your current grade. Earlier scores remain for
              history.
            </p>
          </section>
        </aside>
      </div>
    </section>
  )
}
