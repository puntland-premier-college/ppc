import { ArrowRight, BookOpen, CalendarDays, Clock3 } from 'lucide-react'
import Link from 'next/link'

import { Notice } from '@/components/shared/notice'
import { calendarEvents } from '@/data/schedule'
import { getPortalSession } from '@/lib/auth/access'
import { listStudentPrograms } from '@/lib/student/programs'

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
const WEEKDAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday']

function parseEventDate(value: string) {
  const [dayText, monthName, yearText] = value.trim().split(/\s+/)
  const day = Number(dayText)
  const monthIndex = MONTHS.findIndex((name) => name === monthName)
  const year = Number(yearText)
  if (!day || monthIndex < 0 || !year) return null
  return new Date(year, monthIndex, day)
}

function startOfToday() {
  const now = new Date()
  return new Date(now.getFullYear(), now.getMonth(), now.getDate())
}

function greetingLabel(now: Date) {
  const hour = now.getHours()
  if (hour < 12) return 'Good morning'
  if (hour < 17) return 'Good afternoon'
  return 'Good evening'
}

function formatGreetingDate(now: Date) {
  return `${WEEKDAYS[now.getDay()]}, ${now.getDate()} ${MONTHS[now.getMonth()]} ${now.getFullYear()}`
}

export async function StudentDashboard() {
  const session = await getPortalSession()
  const programsResult = await listStudentPrograms()
  const programs = programsResult.ok ? programsResult.programs : []
  const programsInProgress = programs.filter((program) => program.filterStatus === 'In progress')
  const now = new Date()
  const today = startOfToday()
  const firstName = session?.displayName.split(/\s+/)[0] || 'there'
  const nextProgram = programsInProgress[0] ?? null

  const datedEvents = calendarEvents
    .map((event) => ({ event, date: parseEventDate(event.date) }))
    .filter((item): item is { event: (typeof calendarEvents)[number]; date: Date } => item.date != null)
    .sort((a, b) => a.date.getTime() - b.date.getTime())

  const upcomingEvents = datedEvents.filter((item) => item.date >= today)
  const classPool = (upcomingEvents.length ? upcomingEvents : [...datedEvents].reverse()).filter(
    (item) => item.event.type === 'Live Class',
  )
  const deadlinePool = (upcomingEvents.length ? upcomingEvents : [...datedEvents].reverse()).filter(
    (item) => item.event.type === 'Assignment' || item.event.type === 'Quiz' || item.event.type === 'Exam',
  )
  const upcomingClasses = classPool.slice(0, 3)
  const upcomingDeadlines = deadlinePool.slice(0, 3)
  const showingPastSchedule = upcomingEvents.length === 0

  return (
    <section className="dashboard-content student-dashboard">
      <div className="welcome">
        <div>
          <div className="eyebrow orange-text">{formatGreetingDate(now)}</div>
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
              <h2>{showingPastSchedule ? 'Recent classes' : 'Upcoming classes'}</h2>
            </div>
            <Link className="text-link" href="/student/calendar">
              Calendar <ArrowRight />
            </Link>
          </div>
          <p className="panel-muted student-sample-note">
            Sample schedule — not live database events
            {showingPastSchedule ? '. Showing recent past items because none are upcoming.' : '.'}
          </p>
          {upcomingClasses.length ? (
            <div className="class-list">
              {upcomingClasses.map(({ event, date }) => {
                const isPast = date < today
                return (
                  <div className="class-item" key={`${event.title}-${event.date}`}>
                    <div className="date-box">
                      <strong>{date.getDate()}</strong>
                      <span>{MONTHS[date.getMonth()].slice(0, 3).toUpperCase()}</span>
                    </div>
                    <div>
                      <strong>{event.title.replace(/^Live Class — /, '')}</strong>
                      <span>
                        {isPast ? 'Past · ' : ''}Live class · {event.time}
                      </span>
                    </div>
                    <span className="outline-button student-action-unavailable" title="Join is not available yet">
                      Unavailable
                    </span>
                  </div>
                )
              })}
            </div>
          ) : (
            <p className="panel-muted">No sample live classes are listed.</p>
          )}
        </section>

        <section className="dashboard-section">
          <div className="section-heading">
            <div>
              <div className="eyebrow">Deadlines</div>
              <h2>{showingPastSchedule ? 'Recent deadlines' : 'Coming up'}</h2>
            </div>
            <Link className="text-link" href="/student/results">
              See results <ArrowRight />
            </Link>
          </div>
          <p className="panel-muted student-sample-note">
            Deadlines below are sample calendar items. Published exam scores appear only on Results.
          </p>
          {upcomingDeadlines.length ? (
            <div className="assignment-list">
              {upcomingDeadlines.map(({ event, date }) => {
                const isPast = date < today
                return (
                  <div className="assignment" key={`${event.title}-${event.date}`}>
                    <span className="assignment-status pending">
                      {isPast ? <CalendarDays /> : <Clock3 />}
                    </span>
                    <div>
                      <strong>{event.title}</strong>
                      <span>
                        {isPast ? 'Past · ' : ''}
                        {date.getDate()} {MONTHS[date.getMonth()].slice(0, 3)} {date.getFullYear()} ·{' '}
                        {event.time}
                      </span>
                    </div>
                    <b className="muted">{event.type}</b>
                  </div>
                )
              })}
            </div>
          ) : (
            <div className="assignment-list">
              <div className="assignment">
                <span className="assignment-status pending">
                  <CalendarDays />
                </span>
                <div>
                  <strong>No sample deadlines listed</strong>
                  <span>Check Calendar for the full sample schedule, or Results for published scores.</span>
                </div>
              </div>
            </div>
          )}
        </section>
      </div>
    </section>
  )
}
