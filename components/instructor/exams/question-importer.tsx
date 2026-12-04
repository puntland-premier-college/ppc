'use client'

import { AlertCircle, Check, Download, FileUp, HelpCircle, Upload, X } from 'lucide-react'
import { useRouter } from 'next/navigation'
import { useMemo, useRef, useState, useTransition, type ChangeEvent } from 'react'

import { Notice } from '@/components/shared/notice'
import { importExamQuestions } from '@/lib/exams/actions'
import {
  IMPORT_TEMPLATE,
  MAX_IMPORT_QUESTIONS,
  parseQuestionImport,
  wordHtmlToImportText,
  type ImportedQuestion,
} from '@/lib/exams/question-import'
import type { ExamQuestionType } from '@/types/exam-cbt'

const LETTERS = 'ABCDEFGH'
const TYPE_LABEL: Record<ExamQuestionType, string> = {
  multiple_choice: 'Multiple choice',
  true_false: 'True / False',
  short_answer: 'Direct question',
  essay: 'Essay',
}
const MAX_FILE_BYTES = 5 * 1024 * 1024

function PreviewCard({ q, onLocate }: { q: ImportedQuestion; onLocate: () => void }) {
  const d = q.draft
  const bad = q.problems.length > 0
  return (
    <li className={`exam-import-card${bad ? ' has-problems' : ''}`}>
      <header>
        <span className="exam-builder-number">Q{q.number}</span>
        <span className="exam-builder-type">{TYPE_LABEL[d.questionType]}</span>
        <span className="exam-builder-points">
          {Number(d.points) || 0} mark{Number(d.points) === 1 ? '' : 's'}
        </span>
        <button type="button" className="exam-import-line" onClick={onLocate} title="Show this question in the text">
          line {q.line}
        </button>
      </header>
      <p className="exam-import-prompt">{d.prompt || <em>No question text</em>}</p>
      {d.questionType === 'multiple_choice' || d.questionType === 'true_false' ? (
        <ul className="exam-builder-card-options">
          {d.options.map((label, i) => (
            <li key={i} className={d.correctIndex === i ? 'is-correct' : undefined}>
              <span>{d.correctIndex === i ? <Check /> : LETTERS[i]}</span>
              {label}
            </li>
          ))}
        </ul>
      ) : d.expectedAnswer ? (
        <p className="exam-builder-card-guide">
          <strong>{d.questionType === 'essay' ? 'Marking guide' : 'Model answer'}:</strong> {d.expectedAnswer}
        </p>
      ) : null}
      {bad ? (
        <ul className="exam-import-problems">
          {q.problems.map((p) => (
            <li key={p}>
              <AlertCircle /> {p}
            </li>
          ))}
        </ul>
      ) : null}
    </li>
  )
}

/** Import many questions at once: paste text (e.g. from Word) or upload a .docx / .txt file. */
export function QuestionImporter({
  examId,
  startOrder,
  onClose,
}: {
  examId: string
  startOrder: number
  onClose: () => void
}) {
  const router = useRouter()
  const [text, setText] = useState('')
  const [fileName, setFileName] = useState('')
  const [reading, setReading] = useState(false)
  const [error, setError] = useState('')
  const [showHelp, setShowHelp] = useState(false)
  const [pending, startTransition] = useTransition()
  const textRef = useRef<HTMLTextAreaElement>(null)
  const fileRef = useRef<HTMLInputElement>(null)

  const result = useMemo(() => parseQuestionImport(text), [text])
  const questions = result.questions
  const withProblems = questions.filter((q) => q.problems.length).length
  const totalMarks = questions.reduce((sum, q) => sum + (Number(q.draft.points) || 0), 0)
  const counts = (Object.keys(TYPE_LABEL) as ExamQuestionType[])
    .map((t) => [t, questions.filter((q) => q.draft.questionType === t).length] as const)
    .filter(([, n]) => n > 0)
  const canImport = questions.length > 0 && withProblems === 0 && result.problems.length === 0 && !pending && !reading

  async function readFile(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0]
    event.target.value = ''
    if (!file) return
    setError('')
    if (file.size > MAX_FILE_BYTES) {
      setError('The file is larger than 5 MB.')
      return
    }
    const name = file.name.toLowerCase()
    setReading(true)
    try {
      if (name.endsWith('.docx')) {
        const mammoth = await import('mammoth')
        const { value } = await mammoth.convertToHtml({ arrayBuffer: await file.arrayBuffer() })
        setText(wordHtmlToImportText(value))
      } else if (name.endsWith('.txt') || name.endsWith('.md') || file.type.startsWith('text/')) {
        setText(await file.text())
      } else if (name.endsWith('.doc')) {
        setError('Old Word files (.doc) cannot be read. In Word choose File → Save As → Word Document (.docx), or copy the questions and paste them here.')
        return
      } else {
        setError('Upload a Word document (.docx) or a text file (.txt).')
        return
      }
      setFileName(file.name)
    } catch {
      setError('The file could not be read. Copy the questions from the document and paste them here instead.')
    } finally {
      setReading(false)
    }
  }

  function downloadTemplate() {
    const blob = new Blob([IMPORT_TEMPLATE], { type: 'text/plain;charset=utf-8' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = 'exam-questions-template.txt'
    a.click()
    URL.revokeObjectURL(url)
  }

  function locate(line: number) {
    const el = textRef.current
    if (!el) return
    const lines = text.replace(/\r\n?/g, '\n').split('\n')
    const start = lines.slice(0, line - 1).reduce((n, l) => n + l.length + 1, 0)
    el.focus()
    el.setSelectionRange(start, start + (lines[line - 1]?.length ?? 0))
    const lineHeight = parseFloat(getComputedStyle(el).lineHeight) || 20
    el.scrollTop = Math.max(0, (line - 3) * lineHeight)
  }

  function runImport() {
    if (!canImport) return
    setError('')
    const fd = new FormData()
    fd.set('examId', examId)
    fd.set('text', text)
    fd.set('startOrder', String(startOrder))
    startTransition(async () => {
      const res = await importExamQuestions(fd)
      if (!res.ok) {
        setError(res.message)
        // Some questions may have been saved before a failure.
        router.refresh()
        return
      }
      router.refresh()
      onClose()
    })
  }

  return (
    <section className="exam-import" aria-label="Import questions">
      <header className="exam-import-head">
        <div>
          <h3>Import questions</h3>
          <p>Paste your questions (for example from Word) or upload a file. Check the preview, then import them all at once.</p>
        </div>
        <button type="button" className="exam-builder-icon" onClick={onClose} disabled={pending} aria-label="Close import">
          <X />
        </button>
      </header>

      <div className="exam-import-tools">
        <button type="button" className="outline-button" onClick={() => fileRef.current?.click()} disabled={pending || reading}>
          <FileUp /> {reading ? 'Reading file…' : 'Upload Word or text file'}
        </button>
        <input
          ref={fileRef}
          type="file"
          hidden
          accept=".docx,.txt,.md,.doc,application/vnd.openxmlformats-officedocument.wordprocessingml.document,text/plain"
          onChange={readFile}
        />
        <button type="button" className="outline-button" onClick={downloadTemplate} disabled={pending}>
          <Download /> Download template
        </button>
        {!text ? (
          <button type="button" className="exam-import-link" onClick={() => setText(IMPORT_TEMPLATE)} disabled={pending}>
            Try with an example
          </button>
        ) : null}
        <button type="button" className="exam-import-link" onClick={() => setShowHelp((v) => !v)} aria-expanded={showHelp}>
          <HelpCircle /> How to write the questions
        </button>
        {fileName ? <span className="exam-import-file">{fileName}</span> : null}
      </div>

      {showHelp ? (
        <div className="exam-import-help">
          <ul>
            <li>
              Start every question with its number: <code>1.</code> <code>2.</code> <code>3.</code>
            </li>
            <li>
              <strong>Multiple choice:</strong> write the choices as <code>A.</code> <code>B.</code> <code>C.</code> and the
              correct one as <code>Answer: B</code> (or put <code>*</code> after the correct choice).
            </li>
            <li>
              <strong>True / False:</strong> no choices, just <code>Answer: True</code> or <code>Answer: False</code>.
            </li>
            <li>
              <strong>Direct question:</strong> no choices; <code>Answer:</code> is the model answer only you see.
            </li>
            <li>
              <strong>Essay:</strong> add <code>Type: Essay</code>; <code>Answer:</code> is your marking guide.
            </li>
            <li>
              Marks are optional: <code>Marks: 2</code>. Without it: 1 for choice questions, 2 for direct, 5 for essays.
            </li>
          </ul>
        </div>
      ) : null}

      <div className="exam-import-body">
        <label className="exam-import-text">
          <span>Questions text</span>
          <textarea
            ref={textRef}
            value={text}
            onChange={(e) => setText(e.target.value)}
            placeholder={IMPORT_TEMPLATE}
            spellCheck={false}
            disabled={pending}
          />
        </label>

        <div className="exam-import-preview" aria-live="polite">
          <span className="exam-import-preview-title">Preview</span>
          {questions.length ? (
            <ol>
              {questions.slice(0, MAX_IMPORT_QUESTIONS).map((q) => (
                <PreviewCard key={`${q.number}-${q.line}`} q={q} onLocate={() => locate(q.line)} />
              ))}
            </ol>
          ) : (
            <div className="exam-import-empty">
              <Upload />
              <p>Questions you paste or upload appear here, so you can check them before importing.</p>
            </div>
          )}
        </div>
      </div>

      {result.problems.map((p) => (
        <Notice key={p} tone="error">
          {p}
        </Notice>
      ))}
      {error ? <Notice tone="error">{error}</Notice> : null}

      <footer className="exam-import-foot">
        <div className="exam-import-summary">
          {questions.length ? (
            <>
              <strong>
                {questions.length} question{questions.length === 1 ? '' : 's'} · {Number(totalMarks.toFixed(2))} marks
              </strong>
              <span>{counts.map(([t, n]) => `${n} ${TYPE_LABEL[t].toLowerCase()}`).join(' · ')}</span>
              {withProblems ? (
                <span className="is-bad">
                  {withProblems} question{withProblems === 1 ? ' needs' : 's need'} fixing before you can import
                </span>
              ) : (
                <span className="is-ok">Ready to import · they are added after the existing questions</span>
              )}
            </>
          ) : (
            <span>No questions yet</span>
          )}
        </div>
        <div className="exam-builder-editor-actions">
          <button type="button" className="outline-button" onClick={onClose} disabled={pending}>
            Cancel
          </button>
          <button type="button" className="button" onClick={runImport} disabled={!canImport}>
            {pending
              ? 'Importing…'
              : questions.length
                ? `Import ${questions.length} question${questions.length === 1 ? '' : 's'}`
                : 'Import questions'}
          </button>
        </div>
      </footer>
    </section>
  )
}
