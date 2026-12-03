'use client'

import { ArrowLeft, CalendarClock, Eye, Lock, Pencil, RotateCcw, Send, Target, Undo2 } from 'lucide-react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { useMemo, useState, useTransition } from 'react'

import { FileList, StatusPill } from '@/components/assignments/shared'
import { AssignmentFormModal } from '@/components/instructor/assignments/assignment-form-modal'
import { AssignmentGradeModal } from '@/components/instructor/assignments/assignment-grade-modal'
import { Notice } from '@/components/shared/notice'
import { setAssignmentStatusAction } from '@/lib/assignments/actions'
import { getInitials } from '@/lib/format'
import type { AssignmentDetail, InstructorOfferingOption, StudentRosterSubmission } from '@/types/assignment-live'

type Tab = 'all' | 'tomark' | 'marked' | 'returned' | 'missing'

const TABS: Array<{ key: Tab; label: string; match: (r: StudentRosterSubmission) => boolean }> = [
  { key: 'tomark', label: 'To mark', match: (r) => r.status === 'submitted' || r.status === 'late' },
  { key: 'marked', label: 'Marked', match: (r) => r.status === 'graded' },
  { key: 'returned', label: 'Sent back', match: (r) => r.status === 'returned' },
  { key: 'missing', label: 'Not submitted', match: (r) => !r.latestSubmissionId },
  { key: 'all', label: 'All students', match: () => true },
]

export function InstructorAssignmentDetails({
  assignment: a,
  roster,
  offerings,
}: {
  assignment: AssignmentDetail
  roster: StudentRosterSubmission[]
  offerings: InstructorOfferingOption[]
}) {
  const router = useRouter()
  const [editing, setEditing] = useState(false)
  const [reviewId, setReviewId] = useState<string | null>(null)
  const [message, setMessage] = useState<{ tone: 'success' | 'error'; text: string } | null>(null)
  const [pending, startTransition] = useTransition()

  const counts = useMemo(() => {
    const c = {} as Record<Tab, number>
    for (const t of TABS) c[t.key] = roster.filter(t.match).length
    return c
  }, [roster])
  const [tab, setTab] = useState<Tab>(counts.tomark > 0 ? 'tomark' : 'all')
  const rows = roster.filter(TABS.find((t) => t.key === tab)!.match)
  const marked = roster.filter((r) => r.status === 'graded' && r.score != null)
  const average = marked.length ? Math.round((marked.reduce((t, r) => t + (r.score ?? 0), 0) / marked.length) * 10) / 10 : null
  const submitted = roster.filter((r) => r.latestSubmissionId).length
  const reviewRow = roster.find((r) => r.studentUserId === reviewId) ?? null
  const order = roster.filter((r) => r.latestSubmissionId).map((r) => r.studentUserId)

  const setStatus = (status: 'published' | 'closed' | 'draft', confirmText: string) => {
    if (!confirm(confirmText)) return
    const fd = new FormData()
    fd.set('assignmentId', a.id)
    fd.set('status', status)
    startTransition(async () => {
      const r = await setAssignmentStatusAction(fd)
      setMessage({ tone: r.ok ? 'success' : 'error', text: r.message })
      if (r.ok) router.refresh()
    })
  }

  return (
    <>
      <section className="dashboard-content asg-page">
        <Link className="asg-back" href="/instructor/assignments">
          <ArrowLeft size={16} aria-hidden /> All assignments
        </Link>

        <header className="asg-head">
          <div>
            <p className="asg-eyebrow">
              {a.courseCode} · {a.courseName}
            </p>
            <h1>{a.title}</h1>
            <div className="asg-chips">
              <StatusPill status={a.status} label={a.status === 'draft' ? 'Draft — students can’t see it' : undefined} />
              <span className="asg-chip">
                <CalendarClock size={15} aria-hidden /> {a.dueDate ? `Due ${a.dueLabel}` : 'No due date'}
              </span>
              <span className="asg-chip">
                <Target size={15} aria-hidden /> {a.maxScore} points
              </span>
              <span className="asg-chip">
                <RotateCcw size={15} aria-hidden /> {a.maxAttempts == null ? 'Unlimited attempts' : `${a.maxAttempts} attempts`}
                {a.allowLateSubmissions ? ' · late allowed' : ''}
              </span>
            </div>
          </div>
          <div className="asg-head-actions">
            <button type="button" className="outline-button" onClick={() => setEditing(true)}>
              <Pencil size={15} aria-hidden /> Edit
            </button>
            {a.status === 'draft' ? (
              <button
                type="button"
                className="button"
                disabled={pending}
                onClick={() => setStatus('published', 'Publish this assignment? Enrolled students will see it and can submit.')}
              >
                <Send size={15} aria-hidden /> Publish
              </button>
            ) : a.status === 'published' ? (
              <button
                type="button"
                className="outline-button"
                disabled={pending}
                onClick={() => setStatus('closed', 'Close submissions? Students will no longer be able to submit.')}
              >
                <Lock size={15} aria-hidden /> Close submissions
              </button>
            ) : a.status === 'closed' ? (
              <button
                type="button"
                className="button"
                disabled={pending}
                onClick={() => setStatus('published', 'Reopen this assignment for submissions?')}
              >
                <Undo2 size={15} aria-hidden /> Reopen
              </button>
            ) : null}
          </div>
        </header>

        {message ? <Notice tone={message.tone}>{message.text}</Notice> : null}

        <div className="asg-kpis">
          <div>
            <span>Students</span>
            <strong>{a.studentCount}</strong>
          </div>
          <div>
            <span>Submitted</span>
            <strong>
              {submitted}
              <small> / {roster.length}</small>
            </strong>
          </div>
          <div className={counts.tomark ? 'warn' : ''}>
            <span>To mark</span>
            <strong>{counts.tomark}</strong>
          </div>
          <div>
            <span>Sent back</span>
            <strong>{counts.returned}</strong>
          </div>
          <div>
            <span>Average mark</span>
            <strong>{average == null ? '—' : `${average}`}{average == null ? null : <small> / {a.maxScore}</small>}</strong>
          </div>
        </div>

        <div className="asg-layout">
          <div className="asg-main">
            <section className="asg-card">
              <div className="asg-card-head">
                <h2>Student work</h2>
              </div>
              <div className="asg-tabs" role="tablist" aria-label="Filter students">
                {TABS.map((t) => (
                  <button
                    key={t.key}
                    type="button"
                    role="tab"
                    aria-selected={tab === t.key}
                    className={tab === t.key ? 'active' : ''}
                    onClick={() => setTab(t.key)}
                  >
                    {t.label}
                    <span className="asg-tab-count">{counts[t.key]}</span>
                  </button>
                ))}
              </div>
              {rows.length === 0 ? (
                <p className="asg-empty-line">
                  {roster.length === 0 ? 'No students are enrolled in this course yet.' : 'No students in this list.'}
                </p>
              ) : (
                <ul className="asg-roster">
                  {rows.map((r) => (
                    <li key={r.studentUserId}>
                      <span className="asg-avatar" aria-hidden>
                        {getInitials(r.studentName)}
                      </span>
                      <span className="asg-roster-main">
                        <strong>{r.studentName}</strong>
                        <small>
                          {r.studentNumber ?? ''}
                          {r.latestSubmissionId ? ` · ${r.submittedLabel}` : ''}
                          {r.attemptNumber && r.attemptNumber > 1 ? ` · version ${r.attemptNumber}` : ''}
                        </small>
                      </span>
                      <StatusPill status={r.latestSubmissionId ? r.status : 'not_submitted'} />
                      <span className="asg-roster-score">
                        {r.status === 'graded' && r.score != null ? `${r.score} / ${a.maxScore}` : '—'}
                      </span>
                      {r.latestSubmissionId ? (
                        <button
                          type="button"
                          className={r.status === 'submitted' || r.status === 'late' ? 'button button-small' : 'outline-button'}
                          onClick={() => setReviewId(r.studentUserId)}
                        >
                          {r.status === 'submitted' || r.status === 'late' ? (
                            'Mark'
                          ) : (
                            <>
                              <Eye size={14} aria-hidden /> View
                            </>
                          )}
                        </button>
                      ) : (
                        <span className="asg-roster-none">Nothing yet</span>
                      )}
                    </li>
                  ))}
                </ul>
              )}
            </section>
          </div>

          <aside className="asg-side">
            <section className="asg-card">
              <h2>Instructions</h2>
              <p className="asg-prose">{a.description || 'No written instructions.'}</p>
              {a.attachments.length ? (
                <>
                  <h3>Files for students</h3>
                  <FileList files={a.attachments} kind="attachment" />
                </>
              ) : (
                <p className="asg-muted">No files attached. Use Edit to add files for students.</p>
              )}
              <p className="asg-muted asg-type">
                Students submit:{' '}
                {a.submissionType === 'text' ? 'a written answer' : a.submissionType === 'file' ? 'files' : 'a written answer and files'}
              </p>
            </section>
          </aside>
        </div>
      </section>

      {editing ? (
        <AssignmentFormModal mode="edit" offerings={offerings} assignment={a} onClose={() => setEditing(false)} />
      ) : null}

      {reviewRow ? (
        <AssignmentGradeModal
          key={reviewRow.studentUserId + (reviewRow.latestSubmissionId ?? '')}
          assignment={a}
          row={reviewRow}
          position={{ index: order.indexOf(reviewRow.studentUserId), total: order.length }}
          onNext={
            order.indexOf(reviewRow.studentUserId) < order.length - 1
              ? () => setReviewId(order[order.indexOf(reviewRow.studentUserId) + 1])
              : undefined
          }
          onClose={() => setReviewId(null)}
        />
      ) : null}
    </>
  )
}
