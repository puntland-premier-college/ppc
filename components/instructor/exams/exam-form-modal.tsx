'use client'

import { useRouter } from 'next/navigation'
import { useState, useTransition, type FormEvent } from 'react'

import { Modal } from '@/components/shared/modal'
import { Notice } from '@/components/shared/notice'
import { createExam, updateExam } from '@/lib/exams/actions'
import { toDateInputValue, toTimeInputValue } from '@/lib/exams/format'
import type {
  InstructorExamDetail,
  InstructorOfferingOption,
} from '@/types/exam-cbt'

export function ExamFormModal({
  mode,
  offerings,
  exam,
  onClose,
}: {
  mode: 'create' | 'edit'
  offerings: InstructorOfferingOption[]
  exam?: InstructorExamDetail
  onClose: () => void
}) {
  const router = useRouter()
  const [pending, startTransition] = useTransition()
  const [error, setError] = useState<string | null>(null)
  const [status, setStatus] = useState(exam?.status ?? 'draft')

  const onSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    const formData = new FormData(event.currentTarget)
    startTransition(async () => {
      setError(null)
      const result =
        mode === 'create' ? await createExam(formData) : await updateExam(formData)
      if (!result.ok) {
        setError(result.message)
        return
      }
      onClose()
      if (mode === 'create' && result.id) {
        router.push(`/instructor/exams/${result.id}`)
      } else {
        router.refresh()
      }
    })
  }

  return (
    <Modal className="assignment-modal" onClose={onClose} showClose closeOnBackdrop>
      <div className="eyebrow orange-text">Exam setup</div>
      <h2>{mode === 'create' ? 'Create Exam' : 'Edit Exam'}</h2>
      {error ? <Notice tone="error">{error}</Notice> : null}
      {exam?.structureLocked ? (
        <Notice tone="success">
          Structure and timing fields are locked after the first student attempt.
          Title, instructions, and allowed lifecycle fields can still be updated.
        </Notice>
      ) : null}

      <form className="course-form-grid" onSubmit={onSubmit}>
        {mode === 'edit' ? (
          <input type="hidden" name="examId" value={exam?.id ?? ''} />
        ) : null}

        <label className="full-field">
          Title
          <input
            name="title"
            required
            defaultValue={exam?.title ?? ''}
            placeholder="Exam title"
          />
        </label>

        {mode === 'create' ? (
          <label className="full-field">
            Course offering
            <select name="courseOfferingId" required defaultValue="">
              <option value="" disabled>
                Select offering
              </option>
              {offerings.map((o) => (
                <option key={o.id} value={o.id}>
                  {o.label}
                </option>
              ))}
            </select>
          </label>
        ) : (
          <label className="full-field">
            Course
            <input
              readOnly
              value={exam ? `${exam.courseCode} — ${exam.courseName}` : ''}
            />
          </label>
        )}

        <label>
          Exam type
          <select name="examType" defaultValue={exam?.examType ?? 'assessment'}>
            <option value="quiz">Quiz</option>
            <option value="midterm">Midterm</option>
            <option value="final">Final</option>
            <option value="assessment">Assessment</option>
          </select>
        </label>

        <label>
          Status
          <select
            name="status"
            value={status}
            onChange={(e) => setStatus(e.target.value as typeof status)}
          >
            <option value="draft">Draft</option>
            <option value="scheduled">Scheduled</option>
            <option value="open">Open</option>
            <option value="closed">Closed</option>
            <option value="published">Published</option>
            <option value="cancelled">Cancelled</option>
          </select>
        </label>

        <label>
          Exam date (EAT)
          <input
            type="date"
            name="examDate"
            defaultValue={toDateInputValue(exam?.examDate)}
            required={status === 'scheduled' || status === 'open'}
            disabled={exam?.structureLocked}
          />
        </label>

        <label>
          Start time (EAT)
          <input
            type="time"
            name="startTime"
            defaultValue={toTimeInputValue(exam?.startTime)}
            required={status === 'scheduled' || status === 'open'}
            disabled={exam?.structureLocked}
          />
        </label>

        <label>
          Duration (minutes)
          <input
            type="number"
            name="durationMinutes"
            min={1}
            defaultValue={exam?.durationMinutes ?? 60}
            disabled={exam?.structureLocked}
          />
        </label>

        <label>
          Total marks
          <input
            type="number"
            name="maxScore"
            min={1}
            step="0.01"
            defaultValue={exam?.maxScore ?? 100}
            disabled={exam?.structureLocked}
          />
        </label>

        <label className="full-field">
          Instructions
          <textarea
            name="instructions"
            rows={4}
            defaultValue={exam?.instructions ?? ''}
            placeholder="Student-facing instructions"
          />
        </label>

        <p className="modal-muted full-field">
          Draft exams may omit date/time. Scheduled and open exams require both
          date and start time in Africa/Mogadishu (EAT).
        </p>

        <div className="modal-actions full-field">
          <button type="button" className="outline-button" onClick={onClose}>
            Cancel
          </button>
          <button type="submit" className="button" disabled={pending}>
            {pending ? 'Saving…' : mode === 'create' ? 'Create exam' : 'Save changes'}
          </button>
        </div>
      </form>
    </Modal>
  )
}
