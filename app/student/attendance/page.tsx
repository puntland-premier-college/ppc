import { AlertTriangle, CheckCircle2, ClipboardCheck } from 'lucide-react'
import type { Metadata } from 'next'

import { Notice } from '@/components/shared/notice'
import { PageHeader } from '@/components/shared/page-header'
import { getMyAttendance } from '@/lib/attendance/attendance'
import { ATTENDANCE_THRESHOLD, attendanceStanding, formatSessionTime, statusLabel } from '@/lib/attendance/shared'
import { formatCalendarDate } from '@/lib/timezone/somalia'

export const metadata: Metadata = { title: 'Attendance' }
export const dynamic = 'force-dynamic'

export default async function Page() {
  const result = await getMyAttendance()
  const courses = result.ok ? result.data : []
  const low = courses.filter((c) => attendanceStanding(c.percent) === 'low')

  return (
    <section className="dashboard-content attendance-page">
      <PageHeader
        className="assignments-header"
        eyebrow="My learning"
        title="Attendance"
        description={`Your attendance in each course. Late counts as present and excused absences are not counted. Keep each course at ${ATTENDANCE_THRESHOLD}% or more.`}
      />
      {!result.ok ? <Notice tone="error">{result.message}</Notice> : null}

      {low.length ? (
        <div className="attendance-alert" role="status">
          <AlertTriangle aria-hidden />
          <div>
            <strong>Your attendance is below {ATTENDANCE_THRESHOLD}% in {low.map((c) => c.courseCode).join(', ')}.</strong>
            <p>Attend every class from now on, and talk to your instructor if you had a reason to miss classes.</p>
          </div>
        </div>
      ) : null}

      {result.ok && courses.length === 0 ? (
        <div className="student-courses-empty">
          <ClipboardCheck aria-hidden />
          <h2>No attendance yet</h2>
          <p>Your attendance appears here once your instructors start taking the register.</p>
        </div>
      ) : null}

      <div className="my-attendance">
        {courses.map((c) => {
          const standing = attendanceStanding(c.percent)
          const width = c.percent ?? 0
          return (
            <details key={c.offeringId} className={`my-attendance-card is-${standing}`} open={standing === 'low'}>
              <summary>
                <div className="my-attendance-title">
                  <p className="student-course-code">{c.courseCode}</p>
                  <h2>{c.courseTitle}</h2>
                </div>
                <div className="my-attendance-score">
                  <strong className={`attendance-percent is-${standing}`}>
                    {standing === 'low' ? <AlertTriangle aria-hidden /> : standing === 'good' ? <CheckCircle2 aria-hidden /> : null}
                    {c.percent === null ? 'No classes yet' : `${c.percent}%`}
                  </strong>
                  <div className="my-attendance-bar" aria-hidden>
                    <i style={{ width: `${width}%` }} />
                    <b style={{ left: `${ATTENDANCE_THRESHOLD}%` }} />
                  </div>
                  <small>
                    {c.present + c.late} attended · {c.absent} absent
                    {c.excused ? ` · ${c.excused} excused` : ''}
                    {c.late ? ` · ${c.late} late` : ''}
                  </small>
                </div>
              </summary>
              {c.sessions.length ? (
                <ul className="my-attendance-sessions">
                  {c.sessions.map((s) => (
                    <li key={`${s.kind}-${s.id}`} className={s.cancelled ? 'is-cancelled' : `is-${s.status ?? 'unmarked'}`}>
                      <span>
                        <strong>{formatCalendarDate(s.date)}</strong>
                        <small>
                          {[formatSessionTime(s.startTime, null), s.topic].filter(Boolean).join(' · ') || 'Class'}
                        </small>
                      </span>
                      <span className="my-attendance-status">
                        {s.cancelled ? 'Cancelled' : statusLabel(s.status)}
                        {s.note ? <small>{s.note}</small> : null}
                      </span>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="finance-empty">No classes held yet.</p>
              )}
            </details>
          )
        })}
      </div>
    </section>
  )
}
