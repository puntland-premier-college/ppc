'use client'

import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { useState, useTransition, type FormEvent } from 'react'

import { Notice } from '@/components/shared/notice'
import { PageHeader } from '@/components/shared/page-header'
import { StatusBadge } from '@/components/shared/status-badge'
import {
  finalizeExamAttempt,
  gradeExamAnswer,
} from '@/lib/exams/actions'
import {
  formatExamInstant,
  formatQuestionType,
  isManualQuestionType,
  isObjectiveQuestionType,
} from '@/lib/exams/format'
import { StatGrid } from '@/components/shared/stat-grid'
import type {
  InstructorAttemptDetail,
  InstructorAttemptListItem,
  InstructorExamStats,
} from '@/types/exam-cbt'

export function InstructorExamSubmissionsList({
  examId,
  examTitle,
  maxScore,
  stats,
  items,
}: {
  examId: string
  examTitle: string
  maxScore: number
  stats: InstructorExamStats
  items: InstructorAttemptListItem[]
}) {
  return (
    <section className="dashboard-content assignments-page">
      <Link className="back-course-link" href={`/instructor/exams/${examId}`}>
        ← Back to exam
      </Link>
      <PageHeader
        className="assignments-header"
        eyebrow="Submissions"
        title={examTitle}
        description={`Review CBT attempts · max ${maxScore} marks`}
      />

      <StatGrid
        className="assignment-stats"
        items={[
          { label: 'Enrolled', value: String(stats.enrolledCount) },
          { label: 'Started', value: String(stats.startedCount) },
          { label: 'Submitted', value: String(stats.submittedCount) },
          { label: 'Graded', value: String(stats.gradedCount) },
          {
            label: 'Average score',
            value: stats.averageScore == null ? '—' : String(stats.averageScore),
          },
          {
            label: 'Highest',
            value: stats.highestScore == null ? '—' : String(stats.highestScore),
          },
          {
            label: 'Lowest',
            value: stats.lowestScore == null ? '—' : String(stats.lowestScore),
          },
          { label: 'Max marks', value: String(maxScore) },
        ]}
      />

      {items.length === 0 ? (
        <div className="empty-state">
          <p>No attempts yet for this exam.</p>
        </div>
      ) : (
        <div className="table-wrap">
          <table className="data-table">
            <thead>
              <tr>
                <th>Student</th>
                <th>Status</th>
                <th>Started</th>
                <th>Submitted</th>
                <th>Auto</th>
                <th>Manual</th>
                <th>Final</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {items.map((item) => (
                <tr key={item.id}>
                  <td>
                    <strong>{item.studentName}</strong>
                    {item.studentNumber ? (
                      <>
                        <br />
                        <span className="mono modal-muted">{item.studentNumber}</span>
                      </>
                    ) : null}
                  </td>
                  <td>
                    <StatusBadge
                      variant="submission-status"
                      status={item.statusLabel}
                    />
                  </td>
                  <td>{formatExamInstant(item.startedAt)}</td>
                  <td>
                    {item.submittedAt
                      ? formatExamInstant(item.submittedAt)
                      : '—'}
                  </td>
                  <td>{item.autoScore ?? '—'}</td>
                  <td>{item.manualScore ?? '—'}</td>
                  <td>{item.finalScore ?? '—'}</td>
                  <td>
                    <Link
                      href={`/instructor/exams/${examId}/submissions/${item.id}`}
                      className="outline-button"
                    >
                      Review
                    </Link>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  )
}

export function InstructorAttemptGrading({
  detail,
}: {
  detail: InstructorAttemptDetail
}) {
  const router = useRouter()
  const [pending, startTransition] = useTransition()
  const [error, setError] = useState<string | null>(null)
  const [notice, setNotice] = useState<string | null>(null)

  const onGrade = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    const formData = new FormData(event.currentTarget)
    startTransition(async () => {
      setError(null)
      setNotice(null)
      const result = await gradeExamAnswer(formData)
      if (!result.ok) {
        setError(result.message)
        return
      }
      setNotice('Marks saved.')
      router.refresh()
    })
  }

  const onFinalize = (publish: boolean) => {
    const formData = new FormData()
    formData.set('attemptId', detail.attempt.id)
    formData.set('publish', publish ? 'true' : 'false')
    startTransition(async () => {
      setError(null)
      setNotice(null)
      const result = await finalizeExamAttempt(formData)
      if (!result.ok) {
        setError(result.message)
        return
      }
      setNotice(result.message)
      router.refresh()
    })
  }

  return (
    <section className="dashboard-content assignment-details-page">
      <Link
        className="back-course-link"
        href={`/instructor/exams/${detail.examId}/submissions`}
      >
        ← Back to submissions
      </Link>
      <PageHeader
        className="assignments-header"
        eyebrow={detail.examTitle}
        title={detail.attempt.studentName}
        description={`Attempt ${detail.attempt.statusLabel} · max ${detail.maxScore}`}
      />

      {error ? <Notice tone="error">{error}</Notice> : null}
      {notice ? <Notice tone="success">{notice}</Notice> : null}

      <div className="assignment-overview">
        <div>
          <span>Auto score</span>
          <strong>{detail.attempt.autoScore ?? '—'}</strong>
        </div>
        <div>
          <span>Manual score</span>
          <strong>{detail.attempt.manualScore ?? '—'}</strong>
        </div>
        <div>
          <span>Final score</span>
          <strong>{detail.attempt.finalScore ?? '—'}</strong>
        </div>
        <div>
          <span>Status</span>
          <strong>
            <StatusBadge
              variant="submission-status"
              status={detail.attempt.statusLabel}
            />
          </strong>
        </div>
      </div>

      {detail.attempt.status !== 'in_progress' ? (
        <div className="modal-actions" style={{ justifyContent: 'flex-start', marginBottom: 16 }}>
          <button
            type="button"
            className="button"
            disabled={pending}
            onClick={() => onFinalize(false)}
          >
            Finalize grading
          </button>
          <button
            type="button"
            className="outline-button"
            disabled={pending}
            onClick={() => onFinalize(true)}
          >
            Finalize & publish result
          </button>
        </div>
      ) : (
        <Notice tone="success">
          This attempt is still in progress. Manual grading is available after
          submission or expiry.
        </Notice>
      )}

      <ol className="exam-question-list">
        {detail.answers.map((answer, index) => (
          <li key={answer.questionId} className="exam-question-card">
            <div className="exam-question-card-head">
              <strong>
                Q{index + 1}. {formatQuestionType(answer.questionType)}
              </strong>
              <span>
                {answer.awardedPoints ?? '—'} / {answer.points}
              </span>
            </div>
            <p>{answer.prompt}</p>

            {isObjectiveQuestionType(answer.questionType) ? (
              <>
                <p>
                  Student answer:{' '}
                  <strong>{answer.selectedOptionLabel ?? 'No selection'}</strong>
                </p>
                <p className="modal-muted">
                  Correct:{' '}
                  {answer.options.find((o) => o.id === answer.correctOptionId)
                    ?.label ?? '—'}
                </p>
                <p className="modal-muted">Auto-graded · {answer.gradingStatus}</p>
              </>
            ) : null}

            {isManualQuestionType(answer.questionType) ? (
              <>
                <p style={{ whiteSpace: 'pre-wrap' }}>
                  {answer.textResponse || (
                    <span className="modal-muted">No response</span>
                  )}
                </p>
                {answer.expectedAnswer ? (
                  <p className="modal-muted">Guidance: {answer.expectedAnswer}</p>
                ) : null}
                {answer.id ? (
                  <form className="course-form-grid" onSubmit={onGrade}>
                    <input type="hidden" name="answerId" value={answer.id} />
                    <label>
                      Marks
                      <input
                        type="number"
                        name="awardedPoints"
                        min={0}
                        max={answer.points}
                        step="0.01"
                        required
                        defaultValue={answer.awardedPoints ?? ''}
                      />
                    </label>
                    <label>
                      Feedback
                      <input name="feedback" defaultValue={answer.feedback ?? ''} />
                    </label>
                    <div className="full-field">
                      <button
                        type="submit"
                        className="button"
                        disabled={
                          pending || detail.attempt.status === 'in_progress'
                        }
                      >
                        Save marks
                      </button>
                    </div>
                  </form>
                ) : (
                  <p className="modal-muted">No answer row yet for this question.</p>
                )}
              </>
            ) : null}
          </li>
        ))}
      </ol>
    </section>
  )
}
