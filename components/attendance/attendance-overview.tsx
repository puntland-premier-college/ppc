import { AlertTriangle, ClipboardCheck } from 'lucide-react'
import Link from 'next/link'

import type { OfferingOverview } from '@/lib/attendance/attendance'
import { ATTENDANCE_THRESHOLD, attendanceStanding } from '@/lib/attendance/shared'

/** One card per course offering with attendance at a glance. */
export function AttendanceOverview({
  offerings,
  basePath,
  secondaryLabel,
}: {
  offerings: OfferingOverview[]
  basePath: string
  /** What the line under the title shows: semester (instructor) or instructor name (admin). */
  secondaryLabel: string
}) {
  if (!offerings.length) {
    return (
      <div className="student-courses-empty">
        <ClipboardCheck aria-hidden />
        <h2>No courses yet</h2>
        <p>Courses with registered students appear here. Attendance is taken for each class session.</p>
      </div>
    )
  }
  return (
    <div className="attendance-overview">
      {offerings.map((o) => {
        const standing = attendanceStanding(o.averagePercent)
        return (
          <article key={o.id} className="attendance-overview-card">
            <header>
              <p className="student-course-code">{o.courseCode}</p>
              <h2>{o.courseTitle}</h2>
              <small>
                {secondaryLabel}: {o.placement}
              </small>
            </header>
            <dl>
              <div>
                <dt>Students</dt>
                <dd>{o.students}</dd>
              </div>
              <div>
                <dt>Sessions held</dt>
                <dd>{o.sessionsHeld}</dd>
              </div>
              <div>
                <dt>Average</dt>
                <dd className={`attendance-percent is-${standing}`}>{o.averagePercent === null ? '—' : `${o.averagePercent}%`}</dd>
              </div>
              <div className={o.belowThreshold ? 'is-bad' : undefined}>
                <dt>Below {ATTENDANCE_THRESHOLD}%</dt>
                <dd>
                  {o.belowThreshold ? <AlertTriangle aria-hidden /> : null}
                  {o.belowThreshold}
                </dd>
              </div>
            </dl>
            {o.unmarked ? <p className="attendance-unmarked">{o.unmarked} attendance marks missing</p> : null}
            <Link className="button" href={`${basePath}/${o.id}`}>
              Open attendance
            </Link>
          </article>
        )
      })}
    </div>
  )
}
