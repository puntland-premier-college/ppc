'use client'

import { ArrowLeft, CheckCheck, MapPin, MessageSquare, Video } from 'lucide-react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { useMemo, useState, useTransition } from 'react'

import { Notice } from '@/components/shared/notice'
import { saveRegister } from '@/lib/attendance/actions'
import type { SessionRegister } from '@/lib/attendance/attendance'
import { ATTENDANCE_STATUSES, formatSessionTime, isSessionDue, type AttendanceStatus } from '@/lib/attendance/shared'
import { formatCalendarDate } from '@/lib/timezone/somalia'

type Mark = { status: AttendanceStatus | null; note: string; noteOpen: boolean }

export function AttendanceRegister({ data, backHref, today }: { data: SessionRegister; backHref: string; today: string }) {
  const router = useRouter()
  const [pending, start] = useTransition()
  const [result, setResult] = useState<{ ok: boolean; message: string } | null>(null)
  const [marks, setMarks] = useState<Record<string, Mark>>(() =>
    Object.fromEntries(data.entries.map((e) => [e.studentId, { status: e.status, note: e.note ?? '', noteOpen: Boolean(e.note) }])),
  )
  const [dirty, setDirty] = useState(false)
  const { session, offering } = data
  const due = isSessionDue(session.date, today)
  const editable = data.canEdit && due && !session.cancelled

  const counts = useMemo(() => {
    const c = { present: 0, late: 0, absent: 0, excused: 0, unmarked: 0 }
    for (const m of Object.values(marks)) {
      if (m.status) c[m.status] += 1
      else c.unmarked += 1
    }
    return c
  }, [marks])

  function set(studentId: string, patch: Partial<Mark>) {
    setMarks((all) => ({ ...all, [studentId]: { ...all[studentId], ...patch } }))
    setDirty(true)
    setResult(null)
  }

  function markAllUnmarked(status: AttendanceStatus) {
    setMarks((all) => Object.fromEntries(Object.entries(all).map(([id, m]) => [id, m.status ? m : { ...m, status }])))
    setDirty(true)
    setResult(null)
  }

  function save() {
    const records = Object.entries(marks)
      .filter(([, m]) => m.status)
      .map(([studentId, m]) => ({ studentId, status: m.status, note: m.note }))
    const fd = new FormData()
    fd.set('sessionId', session.id)
    fd.set('records', JSON.stringify(records))
    start(async () => {
      const r = await saveRegister(fd)
      setResult(r)
      if (r.ok) {
        setDirty(false)
        router.refresh()
      }
    })
  }

  return (
    <section className="dashboard-content attendance-page">
      <Link className="student-course-back" href={backHref}>
        <ArrowLeft aria-hidden /> {offering.courseCode} attendance
      </Link>
      <header className="attendance-head">
        <div>
          <p className="eyebrow orange-text">Register · {offering.courseCode}</p>
          <h1>{session.topic || offering.courseTitle}</h1>
          <p className="attendance-register-meta">
            <span>{formatCalendarDate(session.date)}</span>
            {session.startTime ? <span>{formatSessionTime(session.startTime, session.endTime)}</span> : null}
            <span>
              {session.mode === 'online' ? <Video aria-hidden /> : <MapPin aria-hidden />}
              {session.mode === 'online' ? 'Online' : session.location || 'In person'}
            </span>
          </p>
        </div>
      </header>

      {session.cancelled ? <Notice tone="error">This session was cancelled. Restore it from the course page to take attendance.</Notice> : null}
      {!due ? <Notice tone="error">This class has not happened yet. You can take the register on {formatCalendarDate(session.date)} or later.</Notice> : null}
      {!data.canEdit ? <p className="settings-readonly">View only. Only the course instructor or an admin who manages courses can change attendance.</p> : null}

      <div className="register-summary">
        {ATTENDANCE_STATUSES.map((s) => (
          <span key={s.value} className={`register-chip is-${s.value}`}>
            {s.label} <strong>{counts[s.value]}</strong>
          </span>
        ))}
        <span className="register-chip is-unmarked">
          Not marked <strong>{counts.unmarked}</strong>
        </span>
        {editable && counts.unmarked > 0 ? (
          <button type="button" className="outline-button cce-icon-button register-all" disabled={pending} onClick={() => markAllUnmarked('present')}>
            <CheckCheck aria-hidden /> Mark everyone else present
          </button>
        ) : null}
      </div>

      {data.entries.length === 0 ? (
        <p className="finance-empty">No students are registered for this course.</p>
      ) : (
        <ol className="register-list">
          {data.entries.map((e, i) => {
            const m = marks[e.studentId]
            return (
              <li key={e.studentId} className={m.status ? `is-${m.status}` : 'is-unmarked'}>
                <span className="register-index">{i + 1}</span>
                <div className="register-student">
                  <strong>{e.fullName}</strong>
                  <small>{e.studentNumber}</small>
                </div>
                <div className="register-choices" role="radiogroup" aria-label={`Attendance for ${e.fullName}`}>
                  {ATTENDANCE_STATUSES.map((s) => (
                    <label key={s.value} className={`register-choice is-${s.value}${m.status === s.value ? ' is-on' : ''}`}>
                      <input
                        type="radio"
                        aria-label={`${s.label}: ${s.hint}`}
                        name={`att-${e.studentId}`}
                        checked={m.status === s.value}
                        disabled={!editable || pending}
                        onChange={() => set(e.studentId, { status: s.value })}
                      />
                      {s.label}
                    </label>
                  ))}
                </div>
                <button
                  type="button"
                  className={`cce-icon register-note-toggle${m.note ? ' has-note' : ''}`}
                  aria-label={`Note for ${e.fullName}`}
                  title="Add a note"
                  disabled={!editable || pending}
                  onClick={() => set(e.studentId, { noteOpen: !m.noteOpen })}
                >
                  <MessageSquare />
                </button>
                {m.noteOpen ? (
                  <input
                    className="register-note"
                    value={m.note}
                    maxLength={300}
                    disabled={!editable || pending}
                    placeholder="e.g. Sick note received"
                    onChange={(ev) => set(e.studentId, { note: ev.target.value })}
                    aria-label={`Note for ${e.fullName}`}
                  />
                ) : null}
              </li>
            )
          })}
        </ol>
      )}

      {editable ? (
        <div className="settings-footer register-footer">
          <div className="settings-footer-status" aria-live="polite">
            {result ? (
              <Notice tone={result.ok ? 'success' : 'error'}>{result.message}</Notice>
            ) : dirty ? (
              <span>You have unsaved changes.</span>
            ) : counts.unmarked ? (
              <span>{counts.unmarked} student{counts.unmarked === 1 ? '' : 's'} not marked yet.</span>
            ) : null}
          </div>
          <button type="button" className="button" disabled={pending || !dirty} onClick={save} aria-busy={pending}>
            {pending ? 'Saving…' : 'Save register'}
          </button>
        </div>
      ) : null}
    </section>
  )
}
