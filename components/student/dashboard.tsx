import { ArrowRight, BookOpen, CalendarDays, Clock3 } from 'lucide-react'
import Link from 'next/link'

import { Notice } from '@/components/shared/notice'
import { listStudentAssignments } from '@/lib/assignments/queries'
import { getPortalSession } from '@/lib/auth/access'
import { listStudentScheduleEvents } from '@/lib/live-classes/queries'
import { listStudentPrograms } from '@/lib/student/programs'
import {
  eatGreetingPeriod,
  formatEatGreetingDate,
} from '@/lib/timezone/somalia'

const MONTHS = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
]

/** "YYYY-MM-DD" → day number and short month, without timezone shifts. */
function dayParts(iso: string) {
  const [y, m, d] = iso.slice(0, 10).split('-').map(Number)
  return { day: d || 1, month: MONTHS[(m || 1) - 1].slice(0, 3), year: y }
}

function greetingLabel(now: Date) {
  const period = eatGreetingPeriod(now)
  if (period === 'morning') return 'Good morning'
  if (period === 'afternoon') return 'Good afternoon'
  return 'Good evening'
}

export async function StudentDashboard() {
  const session = await getPortalSession()
  const programsResult = await listStudentPrograms()
  const programs = programsResult.ok ? programsResult.programs : []
  const programsInProgress = programs.filter((program) => program.filterStatus === 'In progress')
  const now = new Date()
  const firstName = session?.displayName.split(/\s+/)[0] || 'there'
  const nextProgram = programsInProgress[0] ?? null

  const todayIso = new Intl.DateTimeFormat('en-CA', { timeZone: 'Africa/Mogadishu' }).format(now)

  const [scheduleResult, assignmentsResult] = await Promise.all([
    listStudentScheduleEvents(),
    listStudentAssignments(),
  ])
  const upcomingClasses = (scheduleResult.ok ? scheduleResult.events : [])
    .filter((e) => e.type === 'Live Class' && e.date >= todayIso && e.statusLabel !== 'Completed')
    .slice(0, 3)
  // Work still to do: not submitted yet (and not past due), or sent back for changes.
  const upcomingDeadlines = (assignmentsResult.ok ? assignmentsResult.items : [])
    .filter((a) => a.bucket === 'upcoming' || a.bucket === 'returned')
    .sort((a, b) => (a.dueDate ?? '9999').localeCompare(b.dueDate ?? '9999'))
    .slice(0, 4)

  return (
    <section className="dashboard-content student-dashboard">
      <div className="welcome">
        <div>
          <div className="eyebrow orange-text">{formatEatGreetingDate(now)}</div>
          <h1>
            {greetingLabel(now)}, {firstName}.
          </h1>
          <p>
            {programsResult.ok
              ? nextProgram
                ? `Continue with ${nextProgram.title}.`
                : 'Open My Programs to review your enrollments.'
              : 'Your learning overview could not load enrollments right now.'}
          </p>
        </div>
        <div className="streak student-summary-chip" aria-label="Programs currently in progress">
          <BookOpen />
          <strong>
            {programsResult.ok ? programsInProgress.length : '—'}
            {programsResult.ok
              ? ` program${programsInProgress.length === 1 ? '' : 's'}`
              : ''}
          </strong>
          <span>{programsResult.ok ? 'in progress' : 'unavailable'}</span>
        </div>
      </div>

      {!programsResult.ok ? <Notice tone="error">{programsResult.message}</Notice> : null}

      {programsResult.ok && nextProgram ? (
        <section className="dashboard-section student-next-action" aria-labelledby="next-learning-heading">
          <div className="section-heading">
            <div>
              <div className="eyebrow">Next step</div>
              <h2 id="next-learning-heading">Continue learning</h2>
            </div>
            <Link className="text-link" href="/student/programs">
              My Programs <ArrowRight />
            </Link>
          </div>
          <div className="student-next-action-body">
            <div>
              <p className="student-next-action-meta">{nextProgram.label}</p>
              <h3>{nextProgram.title}</h3>
              <p>
                {nextProgram.nextFocus
                  ? `Next lesson focus: ${nextProgram.nextFocus}`
                  : nextProgram.courseCount > 0
                    ? 'Open your courses to continue with published lessons.'
                    : 'You need a course enrollment before lessons become available.'}
              </p>
              <div className="progress-row">
                {nextProgram.progressPercent == null ? (
                  <p className="panel-muted" style={{ margin: 0 }}>
                    Overall progress unavailable
                  </p>
                ) : (
                  <>
                    <div className="progress">
                      <span style={{ width: `${nextProgram.progressPercent}%` }} />
                    </div>
                    <strong>{nextProgram.progressPercent}%</strong>
                  </>
                )}
              </div>
            </div>
            <Link
              className="button"
              href={nextProgram.continueHref || '/student/courses'}
            >
              {nextProgram.continueHref ? 'Continue learning' : 'My courses'}{' '}
              <ArrowRight />
            </Link>
          </div>
        </section>
      ) : null}

      <div className="dashboard-grid">
        <section className="dashboard-section span-two">
          <div className="section-heading">
            <div>
              <div className="eyebrow">Your learning</div>
              <h2>Programs in progress</h2>
            </div>
            <Link className="text-link" href="/student/programs">
              View all <ArrowRight />
            </Link>
          </div>
          {programsResult.ok && programsInProgress.length ? (
            <div className="enrolled-grid">
              {programsInProgress.map((item) => (
                <article className="learning-card" key={item.enrollmentId}>
                  <div className="learning-card-top">
                    <span className="course-icon">
                      <BookOpen />
                    </span>
                    <span className="pill">{item.statusLabel}</span>
                  </div>
                  <h3>{item.title}</h3>
                  <p>{item.label}</p>
                  <div className="progress-row">
                    {item.progressPercent == null ? (
                      <p className="panel-muted" style={{ margin: 0 }}>
                        Progress unavailable
                      </p>
                    ) : (
                      <>
                        <div className="progress">
                          <span style={{ width: `${item.progressPercent}%` }} />
                        </div>
                        <strong>{item.progressPercent}%</strong>
                      </>
                    )}
                  </div>
                  <div className="next-lesson">
                    <span>Courses enrolled</span>
                    <strong>
                      {item.courseCount} course{item.courseCount === 1 ? '' : 's'}
                    </strong>
                  </div>
                </article>
              ))}
            </div>
          ) : programsResult.ok ? (
            <p className="panel-muted">
              No active program enrollments yet. Completed or pending enrollments appear under My Programs.
            </p>
          ) : (
            <p className="panel-muted">Program enrollments could not be shown on this overview.</p>
          )}
        </section>

        <section className="dashboard-section">
          <div className="section-heading">
            <div>
              <div className="eyebrow">Schedule</div>
              <h2>Upcoming live classes</h2>
            </div>
            <Link className="text-link" href="/student/calendar">
              Calendar <ArrowRight />
            </Link>
          </div>
          {!scheduleResult.ok ? (
            <p className="panel-muted">Your schedule could not be loaded right now.</p>
          ) : upcomingClasses.length ? (
            <div className="class-list">
              {upcomingClasses.map((event) => {
                const d = dayParts(event.date)
                return (
                  <div className="class-item" key={event.id}>
                    <div className="date-box">
                      <strong>{d.day}</strong>
                      <span>{d.month.toUpperCase()}</span>
                    </div>
                    <div>
                      <strong>{event.title}</strong>
                      <span>
                        {event.label} · {event.timeLabel}
                      </span>
                    </div>
                    {event.meetUrl ? (
                      <a className="outline-button" href={event.meetUrl} target="_blank" rel="noopener noreferrer">
                        Join
                      </a>
                    ) : (
                      <span className="outline-button student-action-unavailable">{event.statusLabel}</span>
                    )}
                  </div>
                )
              })}
            </div>
          ) : (
            <p className="panel-muted">No live classes scheduled yet.</p>
          )}
        </section>

        <section className="dashboard-section">
          <div className="section-heading">
            <div>
              <div className="eyebrow">Deadlines</div>
              <h2>Assignments to do</h2>
            </div>
            <Link className="text-link" href="/student/assignments">
              All assignments <ArrowRight />
            </Link>
          </div>
          {!assignmentsResult.ok ? (
            <p className="panel-muted">Your assignments could not be loaded right now.</p>
          ) : upcomingDeadlines.length ? (
            <div className="assignment-list">
              {upcomingDeadlines.map((item) => (
                <Link className="assignment" key={item.id} href={`/student/assignments/${item.id}`}>
                  <span className="assignment-status pending">
                    {item.bucket === 'returned' ? <CalendarDays /> : <Clock3 />}
                  </span>
                  <div>
                    <strong>{item.title}</strong>
                    <span>
                      {item.courseCode} · {item.dueDate ? `Due ${item.dueLabel}` : 'No due date'}
                    </span>
                  </div>
                  <b className="muted">{item.bucket === 'returned' ? 'Needs changes' : 'To do'}</b>
                </Link>
              ))}
            </div>
          ) : (
            <div className="assignment-list">
              <div className="assignment">
                <span className="assignment-status pending">
                  <CalendarDays />
                </span>
                <div>
                  <strong>You’re all caught up</strong>
                  <span>New assignments from your instructors will appear here.</span>
                </div>
              </div>
            </div>
          )}
        </section>
      </div>
    </section>
  )
}
