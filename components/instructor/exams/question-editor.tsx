'use client'

import {
  AlignLeft,
  ArrowDown,
  ArrowUp,
  Check,
  CheckCircle2,
  Copy,
  ListChecks,
  Pencil,
  Plus,
  ToggleLeft,
  Trash2,
  Type,
  Upload,
  X,
} from 'lucide-react'
import { useRouter } from 'next/navigation'
import { useEffect, useRef, useState, useTransition, type KeyboardEvent, type ReactNode } from 'react'

import { QuestionImporter } from '@/components/instructor/exams/question-importer'
import { Notice } from '@/components/shared/notice'
import { blankDraft, draftFrom, draftProblems, toFormData, type Draft } from '@/lib/exams/question-draft'
import {
  deleteExamQuestion,
  reorderExamQuestions,
  upsertExamQuestion,
} from '@/lib/exams/actions'
import type {
  ExamQuestionType,
  InstructorExamDetail,
  InstructorQuestionView,
} from '@/types/exam-cbt'

const MAX_OPTIONS = 8
const LETTERS = 'ABCDEFGH'

const TYPES: Array<{ type: ExamQuestionType; label: string; hint: string; icon: ReactNode }> = [
  { type: 'multiple_choice', label: 'Multiple choice', hint: 'One correct answer, auto-marked', icon: <ListChecks /> },
  { type: 'true_false', label: 'True / False', hint: 'Two choices, auto-marked', icon: <ToggleLeft /> },
  { type: 'short_answer', label: 'Direct question', hint: 'Short written answer, you mark it', icon: <Type /> },
  { type: 'essay', label: 'Essay', hint: 'Long written answer, you mark it', icon: <AlignLeft /> },
]
const TYPE_LABEL = Object.fromEntries(TYPES.map((t) => [t.type, t.label])) as Record<ExamQuestionType, string>

/** One question being written or edited, inline in the list. */
function QuestionEditor({
  examId,
  initial,
  number,
  sortOrder,
  onCancel,
  onSaved,
}: {
  examId: string
  initial: Draft
  number: number
  sortOrder: number
  onCancel: () => void
  onSaved: (addAnother: ExamQuestionType | null) => void
}) {
  const router = useRouter()
  const [draft, setDraft] = useState<Draft>(initial)
  const [showProblems, setShowProblems] = useState(false)
  const [error, setError] = useState('')
  const [pending, startTransition] = useTransition()
  const optionRefs = useRef<Array<HTMLInputElement | null>>([])
  const focusOption = useRef<number | null>(null)
  const problems = draftProblems(draft)

  useEffect(() => {
    if (focusOption.current !== null) {
      optionRefs.current[focusOption.current]?.focus()
      focusOption.current = null
    }
  })

  const set = (patch: Partial<Draft>) => setDraft((prev) => ({ ...prev, ...patch }))

  function switchType(type: ExamQuestionType) {
    if (type === draft.questionType) return
    const keepChoices = type === 'multiple_choice' && draft.questionType === 'multiple_choice'
    set({
      questionType: type,
      options: type === 'true_false' ? ['True', 'False'] : keepChoices ? draft.options : ['', '', '', ''],
      correctIndex: -1,
    })
  }

  function setOption(index: number, value: string) {
    const next = [...draft.options]
    next[index] = value
    set({ options: next })
  }

  function addOption(after = draft.options.length - 1) {
    if (draft.options.length >= MAX_OPTIONS) return
    const next = [...draft.options]
    next.splice(after + 1, 0, '')
    const correctIndex = draft.correctIndex > after ? draft.correctIndex + 1 : draft.correctIndex
    focusOption.current = after + 1
    set({ options: next, correctIndex })
  }

  function removeOption(index: number) {
    if (draft.options.length <= 2) return
    const next = draft.options.filter((_, i) => i !== index)
    const correctIndex =
      draft.correctIndex === index ? -1 : draft.correctIndex > index ? draft.correctIndex - 1 : draft.correctIndex
    focusOption.current = Math.max(0, index - 1)
    set({ options: next, correctIndex })
  }

  // Enter moves to the next empty choice (or adds one); Backspace on an empty choice removes it.
  function onOptionKey(event: KeyboardEvent<HTMLInputElement>, index: number) {
    if (event.key === 'Enter') {
      event.preventDefault()
      if (index + 1 < draft.options.length && !draft.options[index + 1].trim()) {
        optionRefs.current[index + 1]?.focus()
      } else {
        addOption(index)
      }
    } else if (event.key === 'Backspace' && !draft.options[index] && draft.options.length > 2) {
      event.preventDefault()
      removeOption(index)
    }
  }

  function save(addAnother: boolean) {
    if (problems.length) {
      setShowProblems(true)
      return
    }
    setError('')
    startTransition(async () => {
      const result = await upsertExamQuestion(toFormData(examId, draft, sortOrder))
      if (!result.ok) {
        setError(result.message)
        return
      }
      router.refresh()
      onSaved(addAnother ? draft.questionType : null)
    })
  }

  return (
    <div className="exam-builder-editor" aria-label={`Question ${number} editor`}>
      <div className="exam-builder-editor-head">
        <strong>Q{number}</strong>
        <div className="exam-builder-type-tabs" role="tablist" aria-label="Question type">
          {TYPES.map((t) => (
            <button
              key={t.type}
              type="button"
              role="tab"
              aria-selected={draft.questionType === t.type}
              className={draft.questionType === t.type ? 'is-active' : undefined}
              onClick={() => switchType(t.type)}
              disabled={pending}
            >
              {t.icon}
              {t.label}
            </button>
          ))}
        </div>
      </div>

      <label className="exam-builder-prompt">
        <span>Question</span>
        <textarea
          autoFocus
          rows={draft.questionType === 'essay' ? 4 : 3}
          value={draft.prompt}
          onChange={(e) => set({ prompt: e.target.value })}
          placeholder={
            draft.questionType === 'true_false'
              ? 'e.g. HTTP is a stateless protocol.'
              : draft.questionType === 'essay'
                ? 'e.g. Discuss the advantages and disadvantages of cloud computing for small businesses.'
                : 'Type the question…'
          }
          aria-invalid={showProblems && !draft.prompt.trim() ? true : undefined}
          disabled={pending}
        />
      </label>

      {draft.questionType === 'multiple_choice' ? (
        <div className="exam-builder-choices">
          <span className="exam-builder-label">
            Answer choices <small>click the circle to mark the correct one · Enter goes to the next choice</small>
          </span>
          {draft.options.map((label, index) => {
            const correct = draft.correctIndex === index
            return (
              <div key={index} className={`exam-builder-choice${correct ? ' is-correct' : ''}`}>
                <button
                  type="button"
                  className="exam-builder-mark"
                  aria-pressed={correct}
                  aria-label={`Mark choice ${LETTERS[index]} as correct`}
                  onClick={() => set({ correctIndex: index })}
                  disabled={pending}
                >
                  {correct ? <Check /> : LETTERS[index]}
                </button>
                <input
                  ref={(el) => {
                    optionRefs.current[index] = el
                  }}
                  value={label}
                  onChange={(e) => setOption(index, e.target.value)}
                  onKeyDown={(e) => onOptionKey(e, index)}
                  placeholder={`Choice ${LETTERS[index]}`}
                  disabled={pending}
                />
                {/* Out of the tab order so Tab goes choice → choice; Backspace on an empty choice removes it. */}
                <button
                  type="button"
                  tabIndex={-1}
                  className="exam-builder-icon"
                  aria-label={`Remove choice ${LETTERS[index]}`}
                  onClick={() => removeOption(index)}
                  disabled={pending || draft.options.length <= 2}
                >
                  <X />
                </button>
              </div>
            )
          })}
          {draft.options.length < MAX_OPTIONS ? (
            <button type="button" className="exam-builder-add-choice" onClick={() => addOption()} disabled={pending}>
              <Plus /> Add choice
            </button>
          ) : null}
        </div>
      ) : null}

      {draft.questionType === 'true_false' ? (
        <div className="exam-builder-tf" role="radiogroup" aria-label="Correct answer">
          <span className="exam-builder-label">Correct answer</span>
          <div>
            {['True', 'False'].map((label, index) => (
              <button
                key={label}
                type="button"
                role="radio"
                aria-checked={draft.correctIndex === index}
                className={draft.correctIndex === index ? 'is-correct' : undefined}
                onClick={() => set({ correctIndex: index })}
                disabled={pending}
              >
                {draft.correctIndex === index ? <CheckCircle2 /> : null}
                {label}
              </button>
            ))}
          </div>
        </div>
      ) : null}

      {draft.questionType === 'short_answer' || draft.questionType === 'essay' ? (
        <label className="exam-builder-guide">
          <span>
            {draft.questionType === 'short_answer' ? 'Model answer' : 'Marking guide'}{' '}
            <small>only you see this, never students · shown while marking</small>
          </span>
          <textarea
            rows={draft.questionType === 'essay' ? 4 : 2}
            value={draft.expectedAnswer}
            onChange={(e) => set({ expectedAnswer: e.target.value })}
            placeholder={
              draft.questionType === 'short_answer'
                ? 'e.g. TCP — accept "Transmission Control Protocol".'
                : 'e.g. 2 marks: definition · 2 marks: two advantages · 1 mark: example.'
            }
            disabled={pending}
          />
        </label>
      ) : null}

      <div className="exam-builder-editor-foot">
        <label className="exam-builder-marks">
          Marks
          <input
            type="number"
            min={0.5}
            step={0.5}
            value={draft.points}
            onChange={(e) => set({ points: e.target.value })}
            aria-invalid={showProblems && !(Number(draft.points) > 0) ? true : undefined}
            disabled={pending}
          />
        </label>
        <div className="exam-builder-editor-actions">
          <button type="button" className="outline-button" onClick={onCancel} disabled={pending}>
            Cancel
          </button>
          {!draft.id ? (
            <button type="button" className="outline-button" onClick={() => save(true)} disabled={pending}>
              Save &amp; add another
            </button>
          ) : null}
          <button type="button" className="button" onClick={() => save(false)} disabled={pending}>
            {pending ? 'Saving…' : 'Save question'}
          </button>
        </div>
      </div>

      {showProblems && problems.length ? (
        <Notice tone="error" className="exam-builder-problems">
          <span>
            {problems.length === 1 ? problems[0] : 'Fix these before saving:'}
            {problems.length > 1 ? (
              <ul>
                {problems.map((p) => (
                  <li key={p}>{p}</li>
                ))}
              </ul>
            ) : null}
          </span>
        </Notice>
      ) : null}
      {error ? <Notice tone="error">{error}</Notice> : null}
    </div>
  )
}

/** Read-only card for a saved question. */
function QuestionCard({
  question,
  number,
  locked,
  first,
  last,
  busy,
  onEdit,
  onDuplicate,
  onMove,
  onDelete,
}: {
  question: InstructorQuestionView
  number: number
  locked: boolean
  first: boolean
  last: boolean
  busy: boolean
  onEdit: () => void
  onDuplicate: () => void
  onMove: (delta: number) => void
  onDelete: () => void
}) {
  return (
    <article className="exam-builder-card">
      <header>
        <span className="exam-builder-number">Q{number}</span>
        <span className="exam-builder-type">{TYPE_LABEL[question.questionType]}</span>
        <span className="exam-builder-points">
          {question.points} mark{question.points === 1 ? '' : 's'}
        </span>
        {!locked ? (
          <div className="exam-builder-card-actions">
            <button type="button" className="exam-builder-icon" onClick={() => onMove(-1)} disabled={busy || first} aria-label="Move up" title="Move up">
              <ArrowUp />
            </button>
            <button type="button" className="exam-builder-icon" onClick={() => onMove(1)} disabled={busy || last} aria-label="Move down" title="Move down">
              <ArrowDown />
            </button>
            <button type="button" className="exam-builder-icon" onClick={onDuplicate} disabled={busy} aria-label="Duplicate" title="Duplicate">
              <Copy />
            </button>
            <button type="button" className="exam-builder-icon" onClick={onEdit} disabled={busy} aria-label="Edit" title="Edit">
              <Pencil />
            </button>
            <button type="button" className="exam-builder-icon is-danger" onClick={onDelete} disabled={busy} aria-label="Delete" title="Delete">
              <Trash2 />
            </button>
          </div>
        ) : null}
      </header>
      <p className="exam-builder-card-prompt">{question.prompt}</p>
      {question.options.length ? (
        <ul className="exam-builder-card-options">
          {question.options.map((o, i) => {
            const correct = question.correctOptionId === o.id
            return (
              <li key={o.id} className={correct ? 'is-correct' : undefined}>
                <span>{correct ? <Check /> : LETTERS[i]}</span>
                {o.label}
              </li>
            )
          })}
        </ul>
      ) : null}
      {question.expectedAnswer ? (
        <p className="exam-builder-card-guide">
          <strong>{question.questionType === 'essay' ? 'Marking guide' : 'Model answer'}:</strong> {question.expectedAnswer}
        </p>
      ) : null}
    </article>
  )
}

/** Inline exam builder: write, edit, duplicate, reorder and delete questions on one page. */
export function InstructorQuestionManager({ exam }: { exam: InstructorExamDetail }) {
  const router = useRouter()
  const [pending, startTransition] = useTransition()
  const [error, setError] = useState('')
  const [order, setOrder] = useState(exam.questions.map((q) => q.id))
  // null = nothing open; 'new:<type>' = composer; 'import' = importer; otherwise the id being edited.
  const [open, setOpen] = useState<string | null>(null)
  const [composerKey, setComposerKey] = useState(0)

  useEffect(() => {
    setOrder(exam.questions.map((q) => q.id))
  }, [exam.questions])

  const byId = new Map(exam.questions.map((q) => [q.id, q]))
  const questions = order.map((id) => byId.get(id)).filter((q): q is InstructorQuestionView => Boolean(q))
  const totalMarks = questions.reduce((sum, q) => sum + Number(q.points), 0)
  const marksMatch = Math.abs(totalMarks - exam.maxScore) < 0.001
  const locked = exam.structureLocked

  function persistOrder(next: string[]) {
    const fd = new FormData()
    fd.set('examId', exam.id)
    for (const id of next) fd.append('questionId', id)
    return reorderExamQuestions(fd)
  }

  function move(index: number, delta: number) {
    const target = index + delta
    if (target < 0 || target >= order.length) return
    const next = [...order]
    ;[next[index], next[target]] = [next[target], next[index]]
    setOrder(next)
    startTransition(async () => {
      setError('')
      const result = await persistOrder(next)
      if (!result.ok) {
        setError(result.message)
        setOrder(order)
        return
      }
      router.refresh()
    })
  }

  function duplicate(q: InstructorQuestionView, index: number) {
    startTransition(async () => {
      setError('')
      const copy = { ...draftFrom(q), id: undefined }
      const result = await upsertExamQuestion(toFormData(exam.id, copy, order.length))
      if (!result.ok || !('id' in result) || !result.id) {
        setError(result.message)
        return
      }
      // Place the copy right after the original.
      const next = [...order]
      next.splice(index + 1, 0, String(result.id))
      const reordered = await persistOrder(next)
      if (!reordered.ok) setError(reordered.message)
      router.refresh()
    })
  }

  function remove(q: InstructorQuestionView, number: number) {
    if (!window.confirm(`Delete Q${number}? This cannot be undone.`)) return
    const fd = new FormData()
    fd.set('examId', exam.id)
    fd.set('questionId', q.id)
    startTransition(async () => {
      setError('')
      const result = await deleteExamQuestion(fd)
      if (!result.ok) {
        setError(result.message)
        return
      }
      setOrder((prev) => prev.filter((id) => id !== q.id))
      router.refresh()
    })
  }

  const composerType = open?.startsWith('new:') ? (open.slice(4) as ExamQuestionType) : null

  return (
    <div className="exam-builder">
      <div className="exam-builder-summary">
        <div>
          <strong>
            {questions.length} question{questions.length === 1 ? '' : 's'}
          </strong>
          <span>
            {TYPES.map((t) => {
              const count = questions.filter((q) => q.questionType === t.type).length
              return count ? `${count} ${t.label.toLowerCase()}` : null
            })
              .filter(Boolean)
              .join(' · ') || 'No questions yet'}
          </span>
        </div>
        <div className={`exam-builder-total${marksMatch ? ' is-ok' : ''}`} title="Sum of question marks compared with the exam's max score">
          <span>Total marks</span>
          <strong>
            {Number(totalMarks.toFixed(2))} / {exam.maxScore}
          </strong>
        </div>
      </div>

      {locked ? (
        <Notice tone="success">
          Questions are locked because a student has already started this exam. They can no longer be added, edited,
          deleted, or reordered.
        </Notice>
      ) : null}
      {error ? <Notice tone="error">{error}</Notice> : null}

      <ol className="exam-builder-list">
        {questions.map((q, index) => (
          <li key={q.id}>
            {open === q.id ? (
              <QuestionEditor
                examId={exam.id}
                initial={draftFrom(q)}
                number={index + 1}
                sortOrder={index}
                onCancel={() => setOpen(null)}
                onSaved={() => setOpen(null)}
              />
            ) : (
              <QuestionCard
                question={q}
                number={index + 1}
                locked={locked}
                first={index === 0}
                last={index === questions.length - 1}
                busy={pending || open !== null}
                onEdit={() => setOpen(q.id)}
                onDuplicate={() => duplicate(q, index)}
                onMove={(delta) => move(index, delta)}
                onDelete={() => remove(q, index + 1)}
              />
            )}
          </li>
        ))}
        {composerType ? (
          <li key={`composer-${composerKey}`}>
            <QuestionEditor
              examId={exam.id}
              initial={blankDraft(composerType)}
              number={questions.length + 1}
              sortOrder={questions.length}
              onCancel={() => setOpen(null)}
              onSaved={(again) => {
                if (again) {
                  setOpen(`new:${again}`)
                  setComposerKey((k) => k + 1)
                } else {
                  setOpen(null)
                }
              }}
            />
          </li>
        ) : null}
      </ol>

      {!locked && open === 'import' ? (
        <QuestionImporter examId={exam.id} startOrder={questions.length} onClose={() => setOpen(null)} />
      ) : null}

      {!locked && open === null ? (
        <section className="exam-builder-add" aria-label="Add questions">
          <h3>Add questions</h3>
          <p className="exam-builder-add-lead">Write questions one by one, or import many at once from Word or a text file.</p>
          <span className="exam-builder-add-label">Write a question</span>
          <div className="exam-builder-add-grid">
            {TYPES.map((t) => (
              <button key={t.type} type="button" onClick={() => setOpen(`new:${t.type}`)} disabled={pending}>
                <span className="exam-builder-add-icon">{t.icon}</span>
                <strong>{t.label}</strong>
                <small>{t.hint}</small>
              </button>
            ))}
          </div>
          <span className="exam-builder-add-label">Or import</span>
          <button type="button" className="exam-builder-import-cta" onClick={() => setOpen('import')} disabled={pending}>
            <span className="exam-builder-add-icon">
              <Upload />
            </span>
            <span>
              <strong>Import questions</strong>
              <small>Paste from Word or upload a .docx / .txt file. Preview and import the whole exam in one step.</small>
            </span>
            <span className="exam-builder-import-go">Import</span>
          </button>
        </section>
      ) : null}
    </div>
  )
}
