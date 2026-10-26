'use client'

import { useRouter } from 'next/navigation'
import { useState, useTransition, type FormEvent } from 'react'

import { Modal } from '@/components/shared/modal'
import { Notice } from '@/components/shared/notice'
import { upsertExamResult } from '@/lib/admin/exam-actions'
import type { ExamMutationResult } from '@/lib/admin/exam-mutations'
import type { EligibleExamStudent } from '@/lib/admin/exam-shared'
import type { Exam, ExamResult, ExamResultStatus } from '@/types'

export type ResultFormSaveResult = Extract<ExamMutationResult, { ok: true }>

export function ResultEditorModal({
  exam,
  result,
  eligibleStudents,
  takenStudentUserIds = [],
  onClose,
  onSaved,
}: {
  exam: Exam
  result?: ExamResult | null
  eligibleStudents: EligibleExamStudent[]
  takenStudentUserIds?: string[]
  onClose: () => void
  onSaved: (result: ResultFormSaveResult) => void
}) {
  const router = useRouter()
  const [error, setError] = useState('')
  const [pending, startTransition] = useTransition()
  const isEdit = Boolean(result?.id)
  const taken = new Set(takenStudentUserIds)
  const [studentUserId, setStudentUserId] = useState(result?.studentUserId || '')
  const [status, setStatus] = useState<ExamResultStatus>(result?.status || 'Draft')

  const selectableStudents = isEdit
    ? eligibleStudents.filter((item) => item.userId === result?.studentUserId)
    : eligibleStudents.filter((item) => !taken.has(item.userId))

  const selectedStudent =
    selectableStudents.find((item) => item.userId === studentUserId) ||
    eligibleStudents.find((item) => item.userId === result?.studentUserId)

  function submit(form: HTMLFormElement, nextStatus: ExamResultStatus) {
    setError('')
    const formData = new FormData(form)
    formData.set('examId', exam.id)
    formData.set('studentUserId', studentUserId || result?.studentUserId || '')
    formData.set('status', nextStatus)
    if (result?.id) formData.set('id', result.id)

    startTransition(async () => {
      const response = await upsertExamResult(formData)
      if (!response.ok) {
        setError(response.message)
        return
      }
      router.refresh()
      onSaved(response)
    })
  }

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    submit(event.currentTarget, status)
  }

  return (
    <Modal
      className="result-editor-modal"
      onClose={pending ? () => undefined : onClose}
      showClose={!pending}
    >
      <div className="eyebrow orange-text">Result management</div>
      <h2>{isEdit ? 'Edit Student Result' : 'Enter Student Result'}</h2>
      {error ? (
        <Notice tone="error" className="provision-form-notice">
          {error}
        </Notice>
      ) : null}
      <form onSubmit={handleSubmit}>
        {!isEdit ? (
          <label className="full-field">
            Eligible Student
            <select
              required
              disabled={pending || selectableStudents.length === 0}
              value={studentUserId}
              onChange={(event) => setStudentUserId(event.target.value)}
            >
              <option value="">Select student</option>
              {selectableStudents.map((item) => (
                <option key={item.userId} value={item.userId}>
                  {item.name} · {item.number}
                </option>
              ))}
            </select>
          </label>
        ) : null}
        {selectedStudent || result ? (
          <div className="selection-summary">
            <strong>
              {selectedStudent?.name || result?.studentName || result?.studentId}
            </strong>
            <span>
              {selectedStudent?.number || result?.studentId}
              {selectedStudent?.email ? ` · ${selectedStudent.email}` : ''}
            </span>
            <span>
              {exam.courseName || exam.courseCode} · {exam.title}
            </span>
          </div>
        ) : null}

        <div className="form-section-label">Exam Information</div>
        <div className="course-form-grid">
          <label>
            Exam Date
            <input readOnly value={exam.date} />
          </label>
          <label>
            Maximum Score
            <input readOnly value={String(exam.maxScore ?? 100)} />
          </label>
        </div>

        <div className="form-section-label">Result</div>
        <div className="course-form-grid">
          <label>
            Score
            <input
              name="score"
              type="number"
              min={0}
              step="any"
              required
              disabled={pending}
              defaultValue={
                result?.scoreValue != null
                  ? String(result.scoreValue)
                  : result?.score && result.score !== '—'
                    ? result.score.split(' ')[0]
                    : ''
              }
              placeholder="e.g. 82"
            />
          </label>
          <label>
            Grade
            <input
              name="grade"
              disabled={pending}
              defaultValue={result?.grade && result.grade !== '—' ? result.grade : ''}
              placeholder="Optional (e.g. A)"
            />
          </label>
          <label>
            Status
            <select
              disabled={pending}
              value={status}
              onChange={(event) => setStatus(event.target.value as ExamResultStatus)}
            >
              <option>Draft</option>
              <option>Published</option>
              <option>Withheld</option>
            </select>
          </label>
          <label className="full-field">
            Remarks
            <textarea
              name="remarks"
              disabled={pending}
              defaultValue={result?.remarks || ''}
              placeholder="Add remarks for this result."
            />
          </label>
        </div>

        <div className="modal-actions">
          <button type="button" className="outline-button" disabled={pending} onClick={onClose}>
            Cancel
          </button>
          <button
            type="button"
            className="outline-button"
            disabled={pending}
            onClick={(event) => {
              const form = event.currentTarget.form
              if (form) submit(form, 'Draft')
            }}
          >
            {pending ? 'Saving…' : 'Save Draft'}
          </button>
          <button type="submit" className="button" disabled={pending}>
            {pending ? 'Saving…' : 'Save Result'}
          </button>
        </div>
      </form>
    </Modal>
  )
}
