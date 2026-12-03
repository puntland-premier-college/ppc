'use client'

import { CheckCircle2, RotateCcw } from 'lucide-react'
import { useRouter } from 'next/navigation'
import { useState, useTransition } from 'react'

import { FileList, FilePicker, StatusPill } from '@/components/assignments/shared'
import { Modal } from '@/components/shared/modal'
import { Notice } from '@/components/shared/notice'
import {
  deleteFeedbackFileAction,
  gradeSubmissionAction,
  returnSubmissionAction,
  uploadFeedbackFilesAction,
} from '@/lib/assignments/actions'
import type { AssignmentDetail, StudentRosterSubmission } from '@/types/assignment-live'

export function AssignmentGradeModal({
  assignment,
  row,
  position,
  onNext,
  onClose,
}: {
  assignment: AssignmentDetail
  row: StudentRosterSubmission
  position?: { index: number; total: number }
  onNext?: () => void
  onClose: () => void
}) {
  const router = useRouter()
  const [pending, startTransition] = useTransition()
  const [error, setError] = useState<string | null>(null)
  const [done, setDone] = useState<string | null>(null)
  const [score, setScore] = useState(row.status === 'graded' && row.score != null ? String(row.score) : '')
  const [feedback, setFeedback] = useState(row.feedback ?? '')
  const [files, setFiles] = useState<File[]>([])

  const submissionId = row.latestSubmissionId
  if (!submissionId) return null

  const sendFiles = async (): Promise<boolean> => {
    if (files.length === 0) return true
    const fd = new FormData()
    fd.set('submissionId', submissionId)
    for (const f of files) fd.append('files', f)
    const r = await uploadFeedbackFilesAction(fd)
    if (!r.ok) {
      setError(r.message)
      return false
    }
    setFiles([])
    return true
  }

  const run = (mode: 'grade' | 'return') => {
    setError(null)
    setDone(null)
    if (mode === 'grade') {
      const n = Number(score)
      if (score.trim() === '' || !Number.isFinite(n) || n < 0 || n > assignment.maxScore) {
        setError(`Enter a mark between 0 and ${assignment.maxScore}.`)
        return
      }
    } else if (!feedback.trim()) {
      setError('Write what the student should change before sending it back.')
      return
    }
    startTransition(async () => {
      if (!(await sendFiles())) return
      const fd = new FormData()
      fd.set('submissionId', submissionId)
      fd.set('feedback', feedback)
      if (mode === 'grade') fd.set('score', score)
      const r = mode === 'grade' ? await gradeSubmissionAction(fd) : await returnSubmissionAction(fd)
      if (!r.ok) {
        setError(r.message)
        return
      }
      setDone(mode === 'grade' ? 'Mark saved. The student can now see it.' : 'Sent back. The student can now fix it and submit again.')
      router.refresh()
    })
  }

  const removeFeedbackFile = (id: string) => {
    if (!confirm('Remove this file? The student will no longer see it.')) return
    const fd = new FormData()
    fd.set('feedbackFileId', id)
    startTransition(async () => {
      const r = await deleteFeedbackFileAction(fd)
      if (!r.ok) setError(r.message)
      else router.refresh()
    })
  }

  return (
    <Modal className="assignment-modal asg-review" onClose={onClose} showClose closeOnBackdrop>
      <div className="asg-review-head">
        <div>
          <p className="asg-eyebrow">
            {assignment.title}
            {position && position.total > 1 ? ` · ${position.index + 1} of ${position.total}` : ''}
          </p>
          <h2>{row.studentName}</h2>
          <p className="asg-muted">
            {row.studentNumber ?? ''} · Version {row.attemptNumber ?? 1} · {row.submittedLabel}
          </p>
        </div>
        <StatusPill status={row.status} />
      </div>

      <div className="asg-review-grid">
        <section className="asg-review-work">
          <h3>Student’s work</h3>
          {row.textContent ? <p className="asg-quote">{row.textContent}</p> : null}
          <FileList files={row.files} kind="submission_file" />
          {!row.textContent && row.files.length === 0 ? <p className="asg-muted">No content.</p> : null}
        </section>

        <section className="asg-review-form">
          {error ? <Notice tone="error">{error}</Notice> : null}
          {done ? (
            <Notice tone="success">
              <CheckCircle2 size={15} aria-hidden /> {done}
            </Notice>
          ) : null}
          <label className="asg-field">
            <span>Mark (out of {assignment.maxScore})</span>
            <input
              type="number"
              inputMode="decimal"
              min={0}
              max={assignment.maxScore}
              step="0.5"
              value={score}
              onChange={(e) => setScore(e.target.value)}
              placeholder={`0 – ${assignment.maxScore}`}
            />
          </label>
          <label className="asg-field">
            <span>Feedback for the student</span>
            <textarea
              rows={5}
              value={feedback}
              onChange={(e) => setFeedback(e.target.value)}
              placeholder="What was good, and what to improve…"
            />
          </label>
          <div className="asg-field">
            <span>Files for the student (optional)</span>
            {row.feedbackFiles.length ? (
              <FileList files={row.feedbackFiles} kind="feedback_file" onRemove={removeFeedbackFile} removing={pending} />
            ) : null}
            <FilePicker
              name="Feedback files"
              files={files}
              onChange={setFiles}
              hint="e.g. their work with your corrections, or a model answer"
            />
          </div>
          <div className="asg-review-actions">
            <button type="button" className="outline-button" disabled={pending} onClick={() => run('return')}>
              <RotateCcw size={15} aria-hidden /> Send back for changes
            </button>
            <button type="button" className="button" disabled={pending} onClick={() => run('grade')}>
              {pending ? 'Saving…' : 'Save mark'}
            </button>
          </div>
          {done && onNext ? (
            <button type="button" className="text-link asg-next" onClick={onNext}>
              Next student →
            </button>
          ) : null}
        </section>
      </div>
    </Modal>
  )
}
