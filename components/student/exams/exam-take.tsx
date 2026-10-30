'use client'

import Link from 'next/link'
import { useRouter } from 'next/navigation'
import {
  useCallback,
  useEffect,
  useRef,
  useState,
  useTransition,
  type FormEvent,
  type MutableRefObject,
} from 'react'

import { Notice } from '@/components/shared/notice'
import { PageHeader } from '@/components/shared/page-header'
import { StatusBadge } from '@/components/shared/status-badge'
import {
  saveExamAnswer,
  startOrResumeExamAttempt,
  submitExamAttempt,
} from '@/lib/exams/actions'
import {
  formatAttemptStatus,
  formatDurationMinutes,
  formatExamInstant,
} from '@/lib/exams/format'
import type { StudentExamTakeView, StudentQuestionView } from '@/types/exam-cbt'

type FlushFn = () => Promise<void>

function formatRemaining(ms: number): string {
  if (ms <= 0) return '00:00'
  const totalSec = Math.floor(ms / 1000)
  const h = Math.floor(totalSec / 3600)
  const m = Math.floor((totalSec % 3600) / 60)
  const s = totalSec % 60
  const pad = (n: number) => String(n).padStart(2, '0')
  if (h > 0) return `${pad(h)}:${pad(m)}:${pad(s)}`
  return `${pad(m)}:${pad(s)}`
}

function ExamTimer({
  expiresAt,
  onExpired,
}: {
  expiresAt: string
  onExpired: () => void
}) {
  const [remainingMs, setRemainingMs] = useState(() => {
    return new Date(expiresAt).getTime() - Date.now()
  })
  const fired = useRef(false)

  useEffect(() => {
    fired.current = false
    const tick = () => {
      const ms = new Date(expiresAt).getTime() - Date.now()
      setRemainingMs(ms)
      if (ms <= 0 && !fired.current) {
        fired.current = true
        onExpired()
      }
    }
    tick()
    const id = window.setInterval(tick, 1000)
    return () => window.clearInterval(id)
  }, [expiresAt, onExpired])

  const urgent = remainingMs > 0 && remainingMs < 5 * 60 * 1000

  return (
    <div
      className="exam-timer"
      role="timer"
      aria-live="polite"
      style={{
        fontWeight: 700,
        fontVariantNumeric: 'tabular-nums',
        color: urgent || remainingMs <= 0 ? 'var(--orange)' : undefined,
      }}
    >
      Time remaining: {formatRemaining(remainingMs)}
      <span className="modal-muted" style={{ display: 'block', fontWeight: 400 }}>
        Server closes at {formatExamInstant(expiresAt)}
      </span>
    </div>
  )
}

function QuestionInput({
  question,
  attemptId,
  disabled,
  onSaved,
  flushRegistry,
}: {
  question: StudentQuestionView
  attemptId: string
  disabled: boolean
  onSaved: (state: 'saving' | 'saved' | 'error', message?: string) => void
  flushRegistry: MutableRefObject<Map<string, FlushFn>>
}) {
  const [selected, setSelected] = useState(question.selectedOptionId)
  const [text, setText] = useState(question.textResponse ?? '')
  const [pending, startTransition] = useTransition()
  const debounceRef = useRef<number | null>(null)
  const latestText = useRef(text)
  const latestSelected = useRef(selected)

  latestText.current = text
  latestSelected.current = selected

  const persist = useCallback(
    (selectedOptionId: string | null, textResponse: string) => {
      const formData = new FormData()
      formData.set('attemptId', attemptId)
      formData.set('questionId', question.id)
      if (selectedOptionId) formData.set('selectedOptionId', selectedOptionId)
      formData.set('textResponse', textResponse)
      onSaved('saving')
      return new Promise<void>((resolve) => {
        startTransition(async () => {
          const result = await saveExamAnswer(formData)
          if (!result.ok) {
            onSaved('error', result.message)
          } else {
            onSaved('saved')
          }
          resolve()
        })
      })
    },
    [attemptId, onSaved, question.id],
  )

  useEffect(() => {
    const flush: FlushFn = async () => {
      if (debounceRef.current) {
        window.clearTimeout(debounceRef.current)
        debounceRef.current = null
      }
      if (
        question.questionType === 'multiple_choice' ||
        question.questionType === 'true_false'
      ) {
        if (latestSelected.current) {
          await persist(latestSelected.current, '')
        }
        return
      }
      await persist(null, latestText.current)
    }
    flushRegistry.current.set(question.id, flush)
    return () => {
      flushRegistry.current.delete(question.id)
      if (debounceRef.current) window.clearTimeout(debounceRef.current)
    }
  }, [flushRegistry, persist, question.id, question.questionType])

  const onSelect = (optionId: string) => {
    setSelected(optionId)
    void persist(optionId, '')
  }

  const onTextChange = (value: string) => {
    setText(value)
    if (debounceRef.current) window.clearTimeout(debounceRef.current)
    debounceRef.current = window.setTimeout(() => {
      void persist(null, value)
    }, 600)
  }

  if (
    question.questionType === 'multiple_choice' ||
    question.questionType === 'true_false'
  ) {
    return (
      <fieldset disabled={disabled || pending}>
        <legend className="sr-only">Options</legend>
        {question.options.map((option) => (
          <label key={option.id} style={{ display: 'block', marginBottom: 8 }}>
            <input
              type="radio"
              name={`q-${question.id}`}
              checked={selected === option.id}
              onChange={() => onSelect(option.id)}
            />{' '}
            {option.label}
          </label>
        ))}
      </fieldset>
    )
  }

  return (
    <label className="full-field">
      <span className="sr-only">Your answer</span>
      <textarea
        rows={question.questionType === 'essay' ? 8 : 3}
        value={text}
        disabled={disabled || pending}
        onChange={(e) => onTextChange(e.target.value)}
        placeholder="Type your answer"
      />
    </label>
  )
}

export function StudentExamTake({ view }: { view: StudentExamTakeView }) {
  const router = useRouter()
  const [pending, startTransition] = useTransition()
  const [error, setError] = useState<string | null>(null)
  const [saveState, setSaveState] = useState<'idle' | 'saving' | 'saved' | 'error'>(
    'idle',
  )
  const [saveMessage, setSaveMessage] = useState<string | null>(null)
  const [attempt, setAttempt] = useState(view.attempt)
  const submittingRef = useRef(false)
  const flushRegistry = useRef(new Map<string, FlushFn>())

  useEffect(() => {
    setAttempt(view.attempt)
  }, [view.attempt])

  const inProgress = attempt?.status === 'in_progress'

  const flushPendingAnswers = useCallback(async () => {
    const flushes = [...flushRegistry.current.values()]
    await Promise.all(flushes.map((fn) => fn()))
  }, [])

  const runSubmit = useCallback(async () => {
    if (!attempt || submittingRef.current) return
    submittingRef.current = true
    setError(null)
    try {
      await flushPendingAnswers()
      const formData = new FormData()
      formData.set('attemptId', attempt.id)
      const result = await submitExamAttempt(formData)
      if (!result.ok) {
        setError(result.message)
        submittingRef.current = false
        return
      }
      router.refresh()
    } catch {
      setError('Submission failed. Please try again.')
      submittingRef.current = false
    }
  }, [attempt, flushPendingAnswers, router])

  const finalizeOnExpiry = useCallback(() => {
    if (submittingRef.current) return
    startTransition(() => {
      void runSubmit()
    })
  }, [runSubmit])

  const onStart = () => {
    if (pending || submittingRef.current) return
    const formData = new FormData()
    formData.set('examId', view.exam.id)
    startTransition(async () => {
      setError(null)
      const result = await startOrResumeExamAttempt(formData)
      if (!result.ok) {
        setError(result.message)
        return
      }
      if (result.data) {
        setAttempt({
          id: String(result.data.id),
          examId: view.exam.id,
          status: String(result.data.status) as NonNullable<
            typeof attempt
          >['status'],
          startedAt: String(result.data.started_at),
          expiresAt: String(result.data.expires_at),
          submittedAt: result.data.submitted_at
            ? String(result.data.submitted_at)
            : null,
          autoScore:
            result.data.auto_score != null
              ? Number(result.data.auto_score)
              : null,
          manualScore:
            result.data.manual_score != null
              ? Number(result.data.manual_score)
              : null,
          finalScore:
            result.data.final_score != null
              ? Number(result.data.final_score)
              : null,
        })
      }
      router.refresh()
    })
  }

  const onSubmit = (event: FormEvent) => {
    event.preventDefault()
    if (!attempt || submittingRef.current) return
    if (
      !window.confirm(
        'Submit this exam? You will not be able to change your answers afterward.',
      )
    ) {
      return
    }
    startTransition(() => {
      void runSubmit()
    })
  }

  const onSaveFeedback = (
    state: 'saving' | 'saved' | 'error',
    message?: string,
  ) => {
    setSaveState(state)
    setSaveMessage(message ?? null)
  }

  return (
    <section className="dashboard-content assignment-details-page">
      <Link className="back-course-link" href="/student/exams">
        ← Back to Exams
      </Link>
      <PageHeader
        className="assignments-header"
        as="header"
        eyebrow={view.exam.courseCode}
        title={view.exam.title}
        description={`${view.exam.courseName} · ${formatDurationMinutes(view.exam.durationMinutes)}`}
      />

      {error ? <Notice tone="error">{error}</Notice> : null}

      {!inProgress ? (
        <section className="assignment-detail-panel">
          <div className="eyebrow">Before you begin</div>
          <h2>Exam instructions</h2>
          <div className="assignment-overview">
            <div>
              <span>Status</span>
              <strong>
                <StatusBadge
                  variant="assignment-status"
                  status={view.exam.statusLabel}
                />
              </strong>
            </div>
            <div>
              <span>Scheduled</span>
              <strong>
                {view.exam.examDateLabel} · {view.exam.startTimeLabel}
              </strong>
            </div>
            <div>
              <span>Duration</span>
              <strong>{formatDurationMinutes(view.exam.durationMinutes)}</strong>
            </div>
            <div>
              <span>Questions</span>
              <strong>{view.questionCount}</strong>
            </div>
            <div>
              <span>Total marks</span>
              <strong>{view.exam.maxScore}</strong>
            </div>
            {attempt ? (
              <div>
                <span>Your attempt</span>
                <strong>
                  <StatusBadge
                    variant="submission-status"
                    status={formatAttemptStatus(attempt.status)}
                  />
                </strong>
              </div>
            ) : null}
          </div>
          {view.exam.instructions ? (
            <p style={{ whiteSpace: 'pre-wrap' }}>{view.exam.instructions}</p>
          ) : (
            <p className="modal-muted">No additional instructions.</p>
          )}

          {view.resultVisible ? (
            <Notice tone="success">
              Published result: {view.resultScore} / {view.exam.maxScore}
              {view.resultRemarks?.trim()
                ? ` — ${view.resultRemarks.trim()}`
                : ''}
            </Notice>
          ) : null}

          {view.canStart ? (
            <>
              <p className="modal-muted">
                Starting calls the server. Availability and remaining time are
                decided by the database — not by your browser clock.
              </p>
              <button
                type="button"
                className="button"
                disabled={pending}
                onClick={onStart}
              >
                {pending ? 'Starting…' : 'Start exam'}
              </button>
            </>
          ) : view.canResume || attempt?.status === 'in_progress' ? (
            <button
              type="button"
              className="button"
              disabled={pending}
              onClick={onStart}
            >
              {pending ? 'Resuming…' : 'Resume exam'}
            </button>
          ) : attempt ? (
            <Notice tone="success">
              This attempt is {formatAttemptStatus(attempt.status).toLowerCase()}
              and cannot be restarted.
            </Notice>
          ) : (
            <Notice tone="success">
              This exam is not open for new attempts yet
              {view.exam.status === 'scheduled'
                ? `. It is scheduled for ${view.exam.examDateLabel} at ${view.exam.startTimeLabel}.`
                : '.'}
            </Notice>
          )}
        </section>
      ) : null}

      {inProgress && attempt ? (
        <form onSubmit={onSubmit}>
          <div
            className="assignment-detail-panel exam-take-toolbar"
            style={{
              position: 'sticky',
              top: 0,
              zIndex: 2,
              display: 'flex',
              justifyContent: 'space-between',
              gap: 16,
              flexWrap: 'wrap',
              alignItems: 'center',
            }}
          >
            <ExamTimer
              expiresAt={attempt.expiresAt}
              onExpired={finalizeOnExpiry}
            />
            <div>
              {saveState === 'saving' ? (
                <span className="modal-muted">Saving…</span>
              ) : null}
              {saveState === 'saved' ? (
                <span className="modal-muted">Answer saved</span>
              ) : null}
              {saveState === 'error' ? (
                <span style={{ color: 'crimson' }}>
                  {saveMessage || 'Save failed'}
                </span>
              ) : null}
            </div>
            <button type="submit" className="button" disabled={pending || submittingRef.current}>
              {pending ? 'Submitting…' : 'Submit exam'}
            </button>
          </div>

          <ol className="exam-question-list">
            {view.questions.map((question, index) => (
              <li key={question.id} className="exam-question-card">
                <div className="exam-question-card-head">
                  <strong>Question {index + 1}</strong>
                  <span>{question.points} marks</span>
                </div>
                <p>{question.prompt}</p>
                <QuestionInput
                  question={question}
                  attemptId={attempt.id}
                  disabled={pending}
                  onSaved={onSaveFeedback}
                  flushRegistry={flushRegistry}
                />
              </li>
            ))}
          </ol>
        </form>
      ) : null}
    </section>
  )
}
