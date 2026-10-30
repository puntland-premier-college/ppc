'use client'

import { useRouter } from 'next/navigation'
import { useEffect, useState, useTransition, type FormEvent } from 'react'

import { Modal } from '@/components/shared/modal'
import { Notice } from '@/components/shared/notice'
import {
  deleteExamQuestion,
  reorderExamQuestions,
  upsertExamQuestion,
} from '@/lib/exams/actions'
import { formatQuestionType } from '@/lib/exams/format'
import type {
  ExamQuestionType,
  InstructorExamDetail,
  InstructorQuestionView,
} from '@/types/exam-cbt'

function QuestionFormModal({
  examId,
  question,
  nextSortOrder,
  onClose,
}: {
  examId: string
  question?: InstructorQuestionView
  nextSortOrder: number
  onClose: () => void
}) {
  const router = useRouter()
  const [pending, startTransition] = useTransition()
  const [error, setError] = useState<string | null>(null)
  const [questionType, setQuestionType] = useState<ExamQuestionType>(
    question?.questionType ?? 'multiple_choice',
  )
  const [options, setOptions] = useState<string[]>(
    question?.options.map((o) => o.label) ?? ['', ''],
  )
  const [correctIndex, setCorrectIndex] = useState(
    question?.correctOptionId
      ? Math.max(
          0,
          question.options.findIndex((o) => o.id === question.correctOptionId),
        )
      : 0,
  )

  const onSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    const formData = new FormData(event.currentTarget)
    for (const label of options) {
      formData.append('optionLabel', label)
    }
    formData.set('correctOptionIndex', String(correctIndex))
    startTransition(async () => {
      setError(null)
      const result = await upsertExamQuestion(formData)
      if (!result.ok) {
        setError(result.message)
        return
      }
      onClose()
      router.refresh()
    })
  }

  return (
    <Modal className="assignment-modal" onClose={onClose} showClose closeOnBackdrop>
      <div className="eyebrow orange-text">Question bank</div>
      <h2>{question ? 'Edit question' : 'Add question'}</h2>
      {error ? <Notice tone="error">{error}</Notice> : null}

      <form className="course-form-grid" onSubmit={onSubmit}>
        <input type="hidden" name="examId" value={examId} />
        {question ? <input type="hidden" name="questionId" value={question.id} /> : null}
        <input
          type="hidden"
          name="sortOrder"
          value={question?.sortOrder ?? nextSortOrder}
        />

        <label>
          Question type
          <select
            name="questionType"
            value={questionType}
            onChange={(e) => setQuestionType(e.target.value as ExamQuestionType)}
          >
            <option value="multiple_choice">Multiple choice</option>
            <option value="true_false">True / False</option>
            <option value="short_answer">Short answer</option>
            <option value="essay">Essay</option>
          </select>
        </label>

        <label>
          Marks
          <input
            type="number"
            name="points"
            min={0.01}
            step="0.01"
            required
            defaultValue={question?.points ?? 1}
          />
        </label>

        <label className="full-field">
          Prompt
          <textarea
            name="prompt"
            rows={3}
            required
            defaultValue={question?.prompt ?? ''}
          />
        </label>

        {questionType === 'multiple_choice' ? (
          <div className="full-field">
            <span>Options (select correct)</span>
            {options.map((label, index) => (
              <div key={index} style={{ display: 'flex', gap: 8, marginTop: 8 }}>
                <input
                  type="radio"
                  name="correctPreview"
                  checked={correctIndex === index}
                  onChange={() => setCorrectIndex(index)}
                  aria-label={`Mark option ${index + 1} correct`}
                />
                <input
                  value={label}
                  onChange={(e) => {
                    const next = [...options]
                    next[index] = e.target.value
                    setOptions(next)
                  }}
                  placeholder={`Option ${index + 1}`}
                  required
                />
                {options.length > 2 ? (
                  <button
                    type="button"
                    className="outline-button"
                    onClick={() => {
                      setOptions(options.filter((_, i) => i !== index))
                      if (correctIndex >= options.length - 1) {
                        setCorrectIndex(0)
                      }
                    }}
                  >
                    Remove
                  </button>
                ) : null}
              </div>
            ))}
            <button
              type="button"
              className="outline-button"
              style={{ marginTop: 8 }}
              onClick={() => setOptions([...options, ''])}
            >
              + Add option
            </button>
          </div>
        ) : null}

        {questionType === 'true_false' ? (
          <fieldset className="full-field">
            <legend>Correct answer</legend>
            <label>
              <input
                type="radio"
                name="tfCorrect"
                checked={correctIndex === 0}
                onChange={() => setCorrectIndex(0)}
              />{' '}
              True
            </label>
            <label>
              <input
                type="radio"
                name="tfCorrect"
                checked={correctIndex === 1}
                onChange={() => setCorrectIndex(1)}
              />{' '}
              False
            </label>
          </fieldset>
        ) : null}

        {questionType === 'short_answer' || questionType === 'essay' ? (
          <label className="full-field">
            {questionType === 'short_answer'
              ? 'Accepted answers / grading guidance'
              : 'Grading guidance'}
            <textarea
              name="expectedAnswer"
              rows={3}
              defaultValue={question?.expectedAnswer ?? ''}
              placeholder="Instructor-only reference (never shown to students)"
            />
          </label>
        ) : null}

        <div className="modal-actions full-field">
          <button type="button" className="outline-button" onClick={onClose}>
            Cancel
          </button>
          <button type="submit" className="button" disabled={pending}>
            {pending ? 'Saving…' : 'Save question'}
          </button>
        </div>
      </form>
    </Modal>
  )
}

export function InstructorQuestionManager({
  exam,
}: {
  exam: InstructorExamDetail
}) {
  const router = useRouter()
  const [pending, startTransition] = useTransition()
  const [error, setError] = useState<string | null>(null)
  const [editorOpen, setEditorOpen] = useState(false)
  const [editing, setEditing] = useState<InstructorQuestionView | undefined>()
  const [order, setOrder] = useState(exam.questions.map((q) => q.id))

  useEffect(() => {
    setOrder(exam.questions.map((q) => q.id))
  }, [exam.questions])

  const byId = new Map(exam.questions.map((q) => [q.id, q]))

  const move = (index: number, delta: number) => {
    const next = [...order]
    const target = index + delta
    if (target < 0 || target >= next.length) return
    ;[next[index], next[target]] = [next[target], next[index]]
    setOrder(next)
  }

  const saveOrder = () => {
    const formData = new FormData()
    formData.set('examId', exam.id)
    for (const id of order) formData.append('questionId', id)
    startTransition(async () => {
      setError(null)
      const result = await reorderExamQuestions(formData)
      if (!result.ok) {
        setError(result.message)
        return
      }
      router.refresh()
    })
  }

  const remove = (questionId: string) => {
    if (!window.confirm('Delete this question?')) return
    const formData = new FormData()
    formData.set('examId', exam.id)
    formData.set('questionId', questionId)
    startTransition(async () => {
      setError(null)
      const result = await deleteExamQuestion(formData)
      if (!result.ok) {
        setError(result.message)
        return
      }
      setOrder((prev) => prev.filter((id) => id !== questionId))
      router.refresh()
    })
  }

  return (
    <div className="assignment-detail-panel">
      <div className="page-section-header">
        <div>
          <h2>Questions</h2>
          <p className="modal-muted">
            {exam.questions.length} question
            {exam.questions.length === 1 ? '' : 's'} · {exam.maxScore} total marks
          </p>
        </div>
        {!exam.structureLocked ? (
          <button
            type="button"
            className="button"
            onClick={() => {
              setEditing(undefined)
              setEditorOpen(true)
            }}
          >
            + Add question
          </button>
        ) : null}
      </div>

      {exam.structureLocked ? (
        <Notice tone="success">
          Exam structure is locked after the first student attempt. Questions
          can no longer be added, edited, deleted, or reordered.
        </Notice>
      ) : null}

      {error ? <Notice tone="error">{error}</Notice> : null}

      {order.length === 0 ? (
        <div className="empty-state">
          <p>No questions yet. Add multiple choice, true/false, short answer, or essay items.</p>
        </div>
      ) : (
        <ol className="exam-question-list">
          {order.map((id, index) => {
            const q = byId.get(id)
            if (!q) return null
            return (
              <li key={id} className="exam-question-card">
                <div className="exam-question-card-head">
                  <strong>
                    Q{index + 1}. {formatQuestionType(q.questionType)}
                  </strong>
                  <span>{q.points} marks</span>
                </div>
                <p>{q.prompt}</p>
                {q.options.length > 0 ? (
                  <ul>
                    {q.options.map((o) => (
                      <li key={o.id}>
                        {o.label}
                        {q.correctOptionId === o.id ? ' ✓' : ''}
                      </li>
                    ))}
                  </ul>
                ) : null}
                {q.expectedAnswer ? (
                  <p className="modal-muted">
                    Guidance: {q.expectedAnswer}
                  </p>
                ) : null}
                {!exam.structureLocked ? (
                  <div className="modal-actions" style={{ justifyContent: 'flex-start' }}>
                    <button
                      type="button"
                      className="outline-button"
                      onClick={() => move(index, -1)}
                      disabled={index === 0 || pending}
                    >
                      Up
                    </button>
                    <button
                      type="button"
                      className="outline-button"
                      onClick={() => move(index, 1)}
                      disabled={index === order.length - 1 || pending}
                    >
                      Down
                    </button>
                    <button
                      type="button"
                      className="outline-button"
                      onClick={() => {
                        setEditing(q)
                        setEditorOpen(true)
                      }}
                    >
                      Edit
                    </button>
                    <button
                      type="button"
                      className="outline-button"
                      onClick={() => remove(q.id)}
                      disabled={pending}
                    >
                      Delete
                    </button>
                  </div>
                ) : null}
              </li>
            )
          })}
        </ol>
      )}

      {!exam.structureLocked && order.length > 1 ? (
        <button
          type="button"
          className="outline-button"
          onClick={saveOrder}
          disabled={pending}
        >
          {pending ? 'Saving order…' : 'Save question order'}
        </button>
      ) : null}

      {editorOpen ? (
        <QuestionFormModal
          examId={exam.id}
          question={editing}
          nextSortOrder={exam.questions.length}
          onClose={() => setEditorOpen(false)}
        />
      ) : null}
    </div>
  )
}
