'use client'

import { FileText } from 'lucide-react'
import { useRouter } from 'next/navigation'
import { useState, useTransition, type FormEvent } from 'react'

import { Modal } from '@/components/shared/modal'
import { Notice } from '@/components/shared/notice'
import {
  createSignedDownloadAction,
  gradeSubmissionAction,
} from '@/lib/assignments/actions'
import type { AssignmentDetail, StudentRosterSubmission } from '@/types/assignment-live'

export function AssignmentGradeModal({
  assignment,
  row,
  onClose,
}: {
  assignment: AssignmentDetail
  row: StudentRosterSubmission
  onClose: () => void
}) {
  const router = useRouter()
  const [pending, startTransition] = useTransition()
  const [error, setError] = useState<string | null>(null)
  const [notice, setNotice] = useState<string | null>(null)

  if (!row.latestSubmissionId) {
    return (
      <Modal className="assignment-modal" onClose={onClose} showClose closeOnBackdrop>
        <div className="eyebrow orange-text">Review submission</div>
        <h2>{row.studentName}</h2>
        <p className="modal-muted">No submission yet for this student.</p>
        <div className="modal-actions">
          <button type="button" className="outline-button" onClick={onClose}>
            Close
          </button>
        </div>
      </Modal>
    )
  }

  const onGrade = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    const formData = new FormData(event.currentTarget)
    formData.set('submissionId', row.latestSubmissionId!)
    startTransition(async () => {
      setError(null)
      const result = await gradeSubmissionAction(formData)
      if (!result.ok) {
        setError(result.message)
        return
      }
      setNotice(result.message)
      router.refresh()
      onClose()
    })
  }

  const downloadFile = (fileId: string) => {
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

  return (
    <Modal className="assignment-modal" onClose={onClose} showClose closeOnBackdrop>
      <div className="eyebrow orange-text">Review latest attempt</div>
      <h2>{row.studentName}</h2>
      <p className="modal-muted">
        {row.studentNumber ?? row.studentUserId} · Attempt {row.attemptNumber ?? '—'} ·{' '}
        {assignment.title}
      </p>
      {error ? <Notice tone="error">{error}</Notice> : null}
      {notice ? <Notice tone="success">{notice}</Notice> : null}

      {row.files.map((file) => (
        <div className="submission-file" key={file.id}>
          <FileText /> {file.fileName}{' '}
          <button
            type="button"
            className="outline-button"
            disabled={pending}
            onClick={() => downloadFile(file.id)}
          >
            Download
          </button>
        </div>
      ))}

      {row.textContent ? (
        <div className="review-text">
          <strong>Student response</strong>
          <p>{row.textContent}</p>
        </div>
      ) : null}

      <form className="course-form-grid" onSubmit={onGrade}>
        <label>
          Score / {assignment.maxScore}
          <input
            type="number"
            name="score"
            min={0}
            max={assignment.maxScore}
            step="0.01"
            required
            defaultValue={row.score ?? ''}
          />
        </label>
        <label className="full-field">
          Feedback
          <textarea
            name="feedback"
            rows={4}
            placeholder="Write feedback for the student"
            defaultValue={row.feedback ?? ''}
          />
        </label>
        <div className="modal-actions full-field">
          <button type="button" className="outline-button" onClick={onClose} disabled={pending}>
            Cancel
          </button>
          <button type="submit" className="button" disabled={pending}>
            {pending ? 'Saving…' : 'Save Grade'}
          </button>
        </div>
      </form>
    </Modal>
  )
}
