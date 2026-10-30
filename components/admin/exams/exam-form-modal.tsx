'use client'

import { useRouter } from 'next/navigation'
import { useMemo, useState, useTransition, type FormEvent } from 'react'

import { Modal } from '@/components/shared/modal'
import { Notice } from '@/components/shared/notice'
import { createExam, updateExam } from '@/lib/admin/exam-actions'
import type { ExamMutationResult } from '@/lib/admin/exam-mutations'
import type { ExamFormOptions } from '@/lib/admin/exam-shared'
import type { Exam, ExamStatus, ExamType } from '@/types'

export type ExamFormSaveResult = Extract<ExamMutationResult, { ok: true }>

export function ExamFormModal({
  exam,
  options,
  onClose,
  onSaved,
}: {
  exam?: Exam
  options: ExamFormOptions
  onClose: () => void
  onSaved: (result: ExamFormSaveResult) => void
}) {
  const isEdit = Boolean(exam)
  const router = useRouter()
  const [error, setError] = useState('')
  const [pending, startTransition] = useTransition()
  const [courseOfferingId, setCourseOfferingId] = useState(exam?.courseOfferingId || '')
  const [examType, setExamType] = useState<ExamType>(exam?.examType || 'Midterm')
  const [status, setStatus] = useState<ExamStatus>(exam?.status || 'Draft')

  const selectedOffering = useMemo(
    () => options.offerings.find((item) => item.id === courseOfferingId),
    [options.offerings, courseOfferingId],
  )

  function submit(form: HTMLFormElement, nextStatus: ExamStatus) {
    setError('')
    const formData = new FormData(form)
    formData.set('courseOfferingId', courseOfferingId)
    formData.set('examType', examType)
    formData.set('status', nextStatus)

    startTransition(async () => {
      const result = isEdit ? await updateExam(formData) : await createExam(formData)
      if (!result.ok) {
        setError(result.message)
        return
      }
      router.refresh()
      onSaved(result)
    })
  }

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    submit(event.currentTarget, status)
  }

  return (
    <Modal
      className="exam-form-modal"
      onClose={pending ? () => undefined : onClose}
      showClose={!pending}
    >
      <div className="eyebrow orange-text">Exams & Results</div>
      <h2>{isEdit ? 'Edit Exam' : 'Create Exam'}</h2>
      {error ? (
        <Notice tone="error" className="provision-form-notice">
          {error}
        </Notice>
      ) : null}
      <form onSubmit={handleSubmit}>
        {isEdit ? <input type="hidden" name="id" value={exam?.id} /> : null}
        <div className="form-section-label">Basic Information</div>
        <div className="course-form-grid">
          <label className="full-field">
            Exam Title
            <input
              name="title"
              required
              disabled={pending}
              defaultValue={exam?.title || ''}
              placeholder="e.g. Midterm Examination"
            />
          </label>
          <label>
            Exam Type
            <select
              disabled={pending}
              value={examType}
              onChange={(event) => setExamType(event.target.value as ExamType)}
            >
              <option>Quiz</option>
              <option>Midterm</option>
              <option>Final</option>
              <option>Assessment</option>
            </select>
          </label>
          <label>
            Status
            <select
              disabled={pending}
              value={status}
              onChange={(event) => setStatus(event.target.value as ExamStatus)}
            >
              <option>Draft</option>
              <option>Scheduled</option>
              <option>Open</option>
              <option>Closed</option>
              <option>Published</option>
              <option>Cancelled</option>
            </select>
          </label>
        </div>

        <div className="form-section-label">Course Offering</div>
        <div className="course-form-grid">
          <label className="full-field">
            Course Offering
            <select
              required
              disabled={pending || isEdit || options.offerings.length === 0}
              value={courseOfferingId}
              onChange={(event) => setCourseOfferingId(event.target.value)}
            >
              <option value="">Select course offering</option>
              {options.offerings.map((item) => (
                <option key={item.id} value={item.id}>
                  {item.label}
                </option>
              ))}
            </select>
            {isEdit ? (
              <span className="provision-password-hint">
                Course offering cannot be changed after the exam is created.
              </span>
            ) : null}
          </label>
        </div>
        {selectedOffering ? (
          <div className="selection-summary">
            <strong>
              {selectedOffering.courseName} ({selectedOffering.courseCode})
            </strong>
            <span>
              {selectedOffering.programName} · {selectedOffering.academicYearName} ·{' '}
              {selectedOffering.semesterName}
            </span>
          </div>
        ) : null}

        <div className="form-section-label">Exam Details</div>
        <p className="modal-muted">
          Exam schedules use Somalia local time (Africa/Mogadishu, UTC+3). Enter
          the date and start time as they apply at the college — values are stored
          as entered and are not converted in the browser.
        </p>
        <div className="course-form-grid">
          <label>
            Exam Date
            <input
              name="examDate"
              type="date"
              disabled={pending}
              defaultValue={exam?.examDateIso || ''}
            />
          </label>
          <label>
            Start Time (Africa/Mogadishu, UTC+3)
            <input
              name="startTime"
              type="time"
              disabled={pending}
              defaultValue={exam?.startTime || ''}
            />
          </label>
          <label>
            Duration (minutes)
            <input
              name="durationMinutes"
              type="number"
              min={1}
              step={1}
              disabled={pending}
              defaultValue={
                exam?.durationMinutes != null ? String(exam.durationMinutes) : ''
              }
              placeholder="e.g. 120"
            />
          </label>
          <label>
            Maximum Score
            <input
              name="maxScore"
              type="number"
              min={0.01}
              step="any"
              required
              disabled={pending}
              defaultValue={exam?.maxScore != null ? String(exam.maxScore) : '100'}
            />
          </label>
          <label className="full-field">
            Instructions
            <textarea
              name="instructions"
              disabled={pending}
              defaultValue={exam?.instructions || ''}
              placeholder="Add instructions for students and invigilators."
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
            {pending ? 'Saving…' : isEdit ? 'Save Changes' : 'Create Exam'}
          </button>
        </div>
      </form>
    </Modal>
  )
}
