'use client'

import { ArrowLeft, CalendarClock, CheckCircle2, Clock3, MessageSquareText, RotateCcw, Send, Target, XCircle } from 'lucide-react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { useState, useTransition, type FormEvent } from 'react'

import { FileList, FilePicker, StatusPill, dueHint } from '@/components/assignments/shared'
import { Notice } from '@/components/shared/notice'
import { createStudentSubmissionAction } from '@/lib/assignments/actions'
import type { StudentAssignmentDetail } from '@/types/assignment-live'

type Banner = { tone: 'blue' | 'amber' | 'green' | 'orange' | 'red'; icon: React.ReactNode; title: string; text: string }

function bannerFor(a: StudentAssignmentDetail): Banner {
  const latest = a.attempts.find((x) => x.isLatest) ?? null
  const due = dueHint(a.dueDate)
  if (latest?.status === 'returned') {
    return {
      tone: 'orange',
      icon: <RotateCcw size={22} />,
      title: 'Your instructor sent this back for changes',
      text: 'Read the feedback below, fix your work and submit it again.',
    }
  }
  if (latest?.status === 'graded') {
    return {
      tone: 'green',
      icon: <CheckCircle2 size={22} />,
      title: `Marked: ${latest.score ?? '—'} / ${a.maxScore}`,
      text: latest.gradedLabel ? `Marked on ${latest.gradedLabel}. See the feedback below.` : 'See the feedback below.',
    }
  }
  if (latest && (latest.status === 'submitted' || latest.status === 'late')) {
    return {
      tone: 'amber',
      icon: <Clock3 size={22} />,
      title: latest.status === 'late' ? 'Submitted late — waiting to be marked' : 'Submitted — waiting to be marked',
      text: `You submitted on ${latest.submittedLabel}. Your instructor will mark it soon.`,
    }
  }
  if (!a.canSubmit) {
    return { tone: 'red', icon: <XCircle size={22} />, title: 'Not submitted', text: a.cannotSubmitReason ?? 'Submissions are closed.' }
  }
  return {
    tone: 'blue',
    icon: <Send size={22} />,
    title: 'Not submitted yet',
    text: due ? `${due.text}. Submit your work using the form below.` : 'Submit your work using the form below.',
  }
}

export function StudentAssignmentDetails({ assignment: a }: { assignment: StudentAssignmentDetail }) {
  const router = useRouter()
  const [pending, startTransition] = useTransition()
  const [error, setError] = useState<string | null>(null)
  const [success, setSuccess] = useState<string | null>(null)
  const [files, setFiles] = useState<File[]>([])
  const [text, setText] = useState('')

  const latest = a.attempts.find((x) => x.isLatest) ?? null
  const banner = bannerFor(a)
  const due = dueHint(a.dueDate)
  const needsText = a.submissionType === 'text' || a.submissionType === 'file_and_text'
  const needsFile = a.submissionType === 'file' || a.submissionType === 'file_and_text'
  const resubmit = a.attempts.length > 0
  const what =
    a.submissionType === 'text' ? 'a written answer' : a.submissionType === 'file' ? 'one or more files' : 'a written answer and files'

  const onSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (!a.canSubmit || pending) return
    if (needsFile && files.length === 0) {
      setError('Add at least one file.')
      return
    }
    if (!confirm(resubmit ? 'Submit this new version? Your instructor will mark the newest one.' : 'Submit your work now?')) return
    const formData = new FormData()
    formData.set('assignmentId', a.id)
    if (needsText) formData.set('textContent', text)
    for (const f of files) formData.append('files', f)
    startTransition(async () => {
      setError(null)
      setSuccess(null)
      const result = await createStudentSubmissionAction(formData)
      if (!result.ok) {
        setError(result.message)
        return
      }
      setSuccess('Your work was submitted. Your instructor has been sent your latest version.')
      setFiles([])
      setText('')
      router.refresh()
    })
  }

  return (
    <section className="dashboard-content asg-page">
      <Link className="asg-back" href="/student/assignments">
        <ArrowLeft size={16} aria-hidden /> All assignments
      </Link>

      <header className="asg-head">
        <div>
          <p className="asg-eyebrow">
            {a.courseCode} · {a.courseName}
          </p>
          <h1>{a.title}</h1>
          <div className="asg-chips">
            <span className={`asg-chip${due ? ` tone-${due.tone}` : ''}`}>
              <CalendarClock size={15} aria-hidden /> {a.dueDate ? `Due ${a.dueLabel}` : 'No due date'}
            </span>
            <span className="asg-chip">
              <Target size={15} aria-hidden /> {a.maxScore} points
            </span>
            <span className="asg-chip">
              <RotateCcw size={15} aria-hidden />
              {a.maxAttempts == null
                ? 'Unlimited attempts'
                : a.attemptCount > a.maxAttempts
                  ? `${a.attemptCount} versions submitted`
                  : `${a.attemptCount} of ${a.maxAttempts} attempts used`}
            </span>
          </div>
        </div>
        <StatusPill status={latest ? latest.status : a.canSubmit ? 'not_submitted' : 'overdue'} />
      </header>

      <div className={`asg-banner tone-${banner.tone}`} role="status">
        <span className="asg-banner-icon" aria-hidden>
          {banner.icon}
        </span>
        <div>
          <strong>{banner.title}</strong>
          <p>{banner.text}</p>
        </div>
      </div>

      {error ? <Notice tone="error">{error}</Notice> : null}
      {success ? <Notice tone="success">{success}</Notice> : null}

      <div className="asg-layout">
        <div className="asg-main">
          <section className="asg-card">
            <h2>Instructions</h2>
            <p className="asg-prose">{a.description || 'Your instructor did not add written instructions.'}</p>
            {a.attachments.length ? (
              <>
                <h3>Files from your instructor</h3>
                <FileList files={a.attachments} kind="attachment" />
              </>
            ) : null}
          </section>

          {latest && (latest.feedback || latest.feedbackFiles.length) ? (
            <section className={`asg-card asg-feedback tone-${latest.status === 'returned' ? 'orange' : 'green'}`}>
              <h2>
                <MessageSquareText size={18} aria-hidden /> Feedback from your instructor
              </h2>
              {latest.feedback ? <p className="asg-prose">{latest.feedback}</p> : null}
              {latest.feedbackFiles.length ? (
                <>
                  <h3>Files returned to you</h3>
                  <FileList files={latest.feedbackFiles} kind="feedback_file" />
                </>
              ) : null}
            </section>
          ) : null}

          {a.canSubmit ? (
            <section className="asg-card">
              <h2>{latest?.status === 'returned' ? 'Submit your corrected work' : resubmit ? 'Submit a new version' : 'Submit your work'}</h2>
              <p className="asg-muted">
                This assignment needs {what}.
                {resubmit && latest?.status !== 'returned' ? ' A new version replaces the one your instructor marks.' : ''}
              </p>
              <form className="asg-form" onSubmit={onSubmit}>
                {needsText ? (
                  <label className="asg-field">
                    <span>Your answer</span>
                    <textarea
                      value={text}
                      onChange={(e) => setText(e.target.value)}
                      rows={8}
                      required
                      placeholder="Write your answer here…"
                    />
                  </label>
                ) : null}
                {needsFile ? (
                  <div className="asg-field">
                    <span>Files</span>
                    <FilePicker name="Files to submit" files={files} onChange={setFiles} required />
                  </div>
                ) : null}
                <div className="asg-form-actions">
                  <button type="submit" className="button" disabled={pending}>
                    <Send size={16} aria-hidden /> {pending ? 'Submitting…' : 'Submit'}
                  </button>
                </div>
              </form>
            </section>
          ) : null}
        </div>

        <aside className="asg-side">
          <section className="asg-card asg-grade">
            <span className="asg-muted">Your mark</span>
            <strong>
              {latest?.status === 'graded' && latest.score != null ? (
                <>
                  {latest.score}
                  <small> / {a.maxScore}</small>
                </>
              ) : latest?.status === 'returned' ? (
                'Needs changes'
              ) : latest ? (
                'Waiting'
              ) : (
                '—'
              )}
            </strong>
            {latest?.status === 'graded' && latest.score != null && a.maxScore ? (
              <div className="asg-meter" aria-hidden>
                <span style={{ width: `${Math.min(100, (latest.score / a.maxScore) * 100)}%` }} />
              </div>
            ) : null}
          </section>

          <section className="asg-card">
            <h2>Your submissions</h2>
            {a.attempts.length === 0 ? (
              <p className="asg-muted">Nothing submitted yet.</p>
            ) : (
              <ol className="asg-timeline">
                {a.attempts.map((t) => (
                  <li key={t.id} className={t.isLatest ? 'latest' : ''}>
                    <div className="asg-timeline-head">
                      <strong>Version {t.attemptNumber}</strong>
                      <StatusPill status={t.status} />
                    </div>
                    <small>{t.submittedLabel}</small>
                    {t.textContent ? <p className="asg-quote">{t.textContent}</p> : null}
                    <FileList files={t.files} kind="submission_file" />
                    {!t.isLatest && t.feedback ? (
                      <p className="asg-old-feedback">
                        <b>Feedback:</b> {t.feedback}
                      </p>
                    ) : null}
                    {!t.isLatest ? <FileList files={t.feedbackFiles} kind="feedback_file" /> : null}
                  </li>
                ))}
              </ol>
            )}
          </section>
        </aside>
      </div>
    </section>
  )
}
