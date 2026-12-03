'use client'

import { AlertTriangle, ArrowLeft, CalendarPlus, CheckCircle2, ClipboardCheck, MapPin, Pencil, Video } from 'lucide-react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { useState, useTransition, type FormEvent } from 'react'

import { Modal } from '@/components/shared/modal'
import { Notice } from '@/components/shared/notice'
import { deleteSession, saveSession, setSessionCancelled } from '@/lib/attendance/actions'
import type { OfferingAttendance } from '@/lib/attendance/attendance'
import {
  ATTENDANCE_THRESHOLD,
  attendanceStanding,
  formatSessionTime,
  isSessionDue,
  type ClassSession,
} from '@/lib/attendance/shared'
import { formatCalendarDate } from '@/lib/timezone/somalia'

type Result = { ok: boolean; message: string }

function sessionState(session: ClassSession, today: string, students: number) {
  if (session.cancelled) return { key: 'cancelled', label: 'Cancelled' }
  if (!isSessionDue(session.date, today)) return { key: 'upcoming', label: 'Upcoming' }
  if (session.kind === 'live') return { key: 'live', label: 'Live class' }
  if (students > 0 && session.marked >= students) return { key: 'done', label: 'Register done' }
  if (session.marked > 0) return { key: 'partial', label: `${session.marked}/${students} marked` }
  return { key: 'due', label: 'Take attendance' }
}

export function AttendanceCourse({
  data,
  basePath,
  backHref,
  backLabel,
  today,
}: {
  data: OfferingAttendance
  basePath: string
  backHref: string
  backLabel: string
  today: string
}) {
  const router = useRouter()
  const [pending, start] = useTransition()
  const [notice, setNotice] = useState<Result | null>(null)
  const [editing, setEditing] = useState<ClassSession | 'new' | null>(null)
  const [formError, setFormError] = useState('')
  const { offering, sessions, students, canEdit } = data
  const due = sessions.filter((s) => s.kind === 'class' && !s.cancelled && isSessionDue(s.date, today) && s.marked < students.length)
  const low = students.filter((s) => attendanceStanding(s.percent) === 'low')

  function run(action: (fd: FormData) => Promise<Result>, fd: FormData, after?: () => void) {
    setFormError('')
    start(async () => {
      const r = await action(fd)
      if (!r.ok) {
        if (editing) setFormError(r.message)
        else setNotice(r)
        return
      }
      after?.()
      setNotice(r)
      router.refresh()
    })
  }

  return (
    <section className="dashboard-content attendance-page">
      <Link className="student-course-back" href={backHref}>
        <ArrowLeft aria-hidden /> {backLabel}
      </Link>
      <header className="attendance-head">
        <div>
          <p className="eyebrow orange-text">Attendance · {offering.courseCode}</p>
          <h1>{offering.courseTitle}</h1>
          <p>{offering.placement}</p>
        </div>
        {canEdit ? (
          <button type="button" className="button cce-icon-button" onClick={() => { setFormError(''); setEditing('new') }}>
            <CalendarPlus aria-hidden /> Add class session
          </button>
        ) : null}
      </header>

      <div className="attendance-stats">
        <div>
          <span>Students</span>
          <strong>{students.length}</strong>
        </div>
        <div>
          <span>Sessions held</span>
          <strong>{sessions.filter((s) => !s.cancelled && isSessionDue(s.date, today)).length}</strong>
        </div>
        <div className={due.length ? 'is-warn' : undefined}>
          <span>Registers to take</span>
          <strong>{due.length}</strong>
        </div>
        <div className={low.length ? 'is-bad' : undefined}>
          <span>Below {ATTENDANCE_THRESHOLD}%</span>
          <strong>{low.length}</strong>
        </div>
      </div>

      {notice ? <Notice tone={notice.ok ? 'success' : 'error'}>{notice.message}</Notice> : null}
      {!canEdit ? (
        <p className="settings-readonly">View only. Only the course instructor or an admin who manages courses can change attendance.</p>
      ) : null}

      <div className="attendance-columns">
        <section className="attendance-card">
          <h2>Class sessions</h2>
          {sessions.length === 0 ? (
            <p className="finance-empty">
              No sessions yet. {canEdit ? 'Add a session for each class meeting, then take the register on the day.' : ''}
            </p>
          ) : (
            <ul className="attendance-sessions">
              {sessions.map((s) => {
                const state = sessionState(s, today, students.length)
                const registerHref =
                  s.kind === 'class' ? `${basePath}/${offering.id}/sessions/${s.id}` : null
                return (
                  <li key={`${s.kind}-${s.id}`} className={`is-${state.key}`}>
                    <div className="attendance-session-date">
                      <strong>{formatCalendarDate(s.date)}</strong>
                      <small>{formatSessionTime(s.startTime, s.endTime)}</small>
                    </div>
                    <div className="attendance-session-copy">
                      <strong>{s.topic || 'Class'}</strong>
                      <small>
                        {s.mode === 'online' ? <Video aria-hidden /> : <MapPin aria-hidden />}
                        {s.kind === 'live' ? 'Live class (online)' : s.mode === 'online' ? 'Online' : s.location || 'In person'}
                      </small>
                    </div>
                    <span className={`attendance-state is-${state.key}`}>{state.label}</span>
                    <div className="attendance-session-actions">
                      {registerHref && !s.cancelled && isSessionDue(s.date, today) ? (
                        <Link className={state.key === 'due' ? 'button' : 'outline-button'} href={registerHref}>
                          <ClipboardCheck aria-hidden /> {state.key === 'done' ? 'View register' : canEdit ? 'Take attendance' : 'View register'}
                        </Link>
                      ) : null}
                      {canEdit && s.kind === 'class' ? (
                        <button
                          type="button"
                          className="cce-icon"
                          title="Edit session"
                          aria-label="Edit session"
                          disabled={pending}
                          onClick={() => { setFormError(''); setEditing(s) }}
                        >
                          <Pencil />
                        </button>
                      ) : null}
                    </div>
                  </li>
                )
              })}
            </ul>
          )}
        </section>

        <section className="attendance-card">
          <h2>Students</h2>
          <p className="settings-hint">
            Late counts as present. Excused is not counted. Below {ATTENDANCE_THRESHOLD}% is shown in red.
          </p>
          {students.length === 0 ? (
            <p className="finance-empty">No students are registered for this course.</p>
          ) : (
            <table className="attendance-students">
              <thead>
                <tr>
                  <th>Student</th>
                  <th title="Present">P</th>
                  <th title="Late">L</th>
                  <th title="Absent">A</th>
                  <th title="Excused">E</th>
                  <th>Attendance</th>
                </tr>
              </thead>
              <tbody>
                {students.map((st) => {
                  const standing = attendanceStanding(st.percent)
                  return (
                    <tr key={st.studentId} className={`is-${standing}`}>
                      <td>
                        <strong>{st.fullName}</strong>
                        <small>{st.studentNumber}</small>
                      </td>
                      <td>{st.present}</td>
                      <td>{st.late}</td>
                      <td>{st.absent}</td>
                      <td>{st.excused}</td>
                      <td>
                        <span className={`attendance-percent is-${standing}`}>
                          {standing === 'low' ? <AlertTriangle aria-hidden /> : standing === 'good' ? <CheckCircle2 aria-hidden /> : null}
                          {st.percent === null ? '—' : `${st.percent}%`}
                        </span>
                        {st.unmarked ? <small className="attendance-unmarked">{st.unmarked} not marked</small> : null}
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          )}
        </section>
      </div>

      {editing ? (
        <SessionModal
          session={editing === 'new' ? null : editing}
          offeringId={offering.id}
          pending={pending}
          error={formError}
          today={today}
          onClose={() => setEditing(null)}
          onSave={(fd) => run(saveSession, fd, () => setEditing(null))}
          onCancelToggle={(s) => {
            const fd = new FormData()
            fd.set('sessionId', s.id)
            fd.set('cancelled', s.cancelled ? 'false' : 'true')
            run(setSessionCancelled, fd, () => setEditing(null))
          }}
          onDelete={(s) => {
            const fd = new FormData()
            fd.set('sessionId', s.id)
            run(deleteSession, fd, () => setEditing(null))
          }}
        />
      ) : null}
    </section>
  )
}

function SessionModal({
  session,
  offeringId,
  pending,
  error,
  today,
  onClose,
  onSave,
  onCancelToggle,
  onDelete,
}: {
  session: ClassSession | null
  offeringId: string
  pending: boolean
  error: string
  today: string
  onClose: () => void
  onSave: (fd: FormData) => void
  onCancelToggle: (s: ClassSession) => void
  onDelete: (s: ClassSession) => void
}) {
  const [mode, setMode] = useState<'in_person' | 'online'>(session?.mode ?? 'in_person')
  function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    const fd = new FormData(e.currentTarget)
    fd.set('mode', mode)
    if (session) fd.set('sessionId', session.id)
    else fd.set('offeringId', offeringId)
    onSave(fd)
  }
  return (
    <Modal onClose={pending ? () => undefined : onClose} showClose={!pending}>
      <div className="eyebrow orange-text">{session ? 'Edit session' : 'New session'}</div>
      <h2>{session ? 'Edit class session' : 'Add a class session'}</h2>
      <p className="modal-muted">One session for each time the class meets. You take the register on that day or later.</p>
      {error ? <Notice tone="error">{error}</Notice> : null}
      <form className="settings-form" onSubmit={submit}>
        <div className="settings-grid">
          <div className="settings-field">
            <label className="settings-label" htmlFor="ses-date">Date</label>
            <input id="ses-date" name="date" type="date" required defaultValue={session?.date ?? today} disabled={pending} />
          </div>
          <div className="settings-field">
            <span className="settings-label">Where</span>
            <div className="attendance-mode" role="radiogroup" aria-label="Where the class happens">
              {(['in_person', 'online'] as const).map((m) => (
                <label key={m} className={mode === m ? 'is-selected' : undefined}>
                  <input type="radio" name="modeChoice" checked={mode === m} onChange={() => setMode(m)} disabled={pending} />
                  {m === 'in_person' ? <MapPin aria-hidden /> : <Video aria-hidden />}
                  {m === 'in_person' ? 'In person' : 'Online'}
                </label>
              ))}
            </div>
          </div>
          <div className="settings-field">
            <label className="settings-label" htmlFor="ses-start">Starts <span className="settings-optional">optional</span></label>
            <input id="ses-start" name="startTime" type="time" defaultValue={session?.startTime?.slice(0, 5) ?? ''} disabled={pending} />
          </div>
          <div className="settings-field">
            <label className="settings-label" htmlFor="ses-end">Ends <span className="settings-optional">optional</span></label>
            <input id="ses-end" name="endTime" type="time" defaultValue={session?.endTime?.slice(0, 5) ?? ''} disabled={pending} />
          </div>
          <div className="settings-field is-wide">
            <label className="settings-label" htmlFor="ses-topic">Topic <span className="settings-optional">optional</span></label>
            <input id="ses-topic" name="topic" maxLength={200} defaultValue={session?.topic ?? ''} disabled={pending} placeholder="e.g. Week 3: Operating systems" />
          </div>
          <div className="settings-field is-wide">
            <label className="settings-label" htmlFor="ses-loc">
              {mode === 'online' ? 'Meeting link' : 'Room'} <span className="settings-optional">optional</span>
            </label>
            <input id="ses-loc" name="location" maxLength={200} defaultValue={session?.location ?? ''} disabled={pending} placeholder={mode === 'online' ? 'https://meet…' : 'e.g. Room 4, Main building'} />
          </div>
        </div>
        <div className="modal-actions attendance-modal-actions">
          {session ? (
            <div className="attendance-danger-actions">
              <button type="button" className="outline-button" disabled={pending} onClick={() => onCancelToggle(session)}>
                {session.cancelled ? 'Restore session' : 'Cancel session'}
              </button>
              {session.marked === 0 ? (
                <button type="button" className="outline-button lifecycle-button danger-outline" disabled={pending} onClick={() => onDelete(session)}>
                  Delete
                </button>
              ) : null}
            </div>
          ) : null}
          <button type="button" className="outline-button" onClick={onClose} disabled={pending}>
            Close
          </button>
          <button type="submit" className="button" disabled={pending}>
            {pending ? 'Saving…' : session ? 'Save session' : 'Add session'}
          </button>
        </div>
      </form>
    </Modal>
  )
}
