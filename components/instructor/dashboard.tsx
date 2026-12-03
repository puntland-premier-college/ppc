import { ArrowRight, BookOpen, CalendarDays, ClipboardCheck, Users, Video } from 'lucide-react'
import Link from 'next/link'
import { Suspense } from 'react'

import { NavButton } from '@/components/shared/nav-button'
import { Notice } from '@/components/shared/notice'
import { Skeleton, StatValueSkeleton } from '@/components/shared/skeleton'
import { InstructorCourseCardsSkeleton } from '@/components/shared/skeletons'
import { listTeachingAttendance } from '@/lib/attendance/attendance'
import { ATTENDANCE_THRESHOLD } from '@/lib/attendance/shared'
import { getPortalSession } from '@/lib/auth/access'
import { listInstructorCourses } from '@/lib/instructor/courses'
import { listInstructorMarkingQueue } from '@/lib/instructor/work-queue'
import { listInstructorLiveClasses } from '@/lib/live-classes/queries'
import {
  eatGreetingPeriod,
  formatEatGreetingDate,
} from '@/lib/timezone/somalia'
import type { TeachingCourse } from '@/types'

function greetingLabel(now: Date) {
  const period = eatGreetingPeriod(now)
  if (period === 'morning') return 'Good morning'
  if (period === 'afternoon') return 'Good afternoon'
  return 'Good evening'
}

async function InstructorGreetingName() {
  const session = await getPortalSession()
  const firstName = session?.displayName.split(/\s+/)[0] || 'there'
  return <>{firstName}</>
}

async function InstructorWelcomeBlurb() {
  const coursesResult = await listInstructorCourses()
  if (!coursesResult.ok) {
    return <>Your teaching overview could not load assigned courses right now.</>
  }
  if (!coursesResult.courses.length) {
    return <>Open My Courses when an admin assigns you to a course offering.</>
  }
  return <>Here&apos;s an overview of your teaching activity.</>
}

async function InstructorCoursesStatFields() {
  const coursesResult = await listInstructorCourses()
  const courses = coursesResult.ok ? coursesResult.courses : []
  const activeCourses = courses.filter((course) => course.status === 'Active')

  return (
    <>
      <div>
        <strong>{coursesResult.ok ? courses.length : '—'}</strong>
        <span>My courses</span>
      </div>
      <small>
        {coursesResult.ok
          ? activeCourses.length
            ? `${activeCourses.length} active this term`
            : courses.length
              ? 'None marked active'
              : 'No offerings assigned'
          : 'Unavailable'}
      </small>
    </>
  )
}

async function InstructorStudentsStatFields() {
  const coursesResult = await listInstructorCourses()
  const totalStudents = coursesResult.ok
    ? coursesResult.courses.reduce((sum, course) => sum + course.students, 0)
    : 0

  return (
    <>
      <div>
        <strong>{coursesResult.ok ? totalStudents : '—'}</strong>
        <span>Total students</span>
      </div>
      <small>{coursesResult.ok ? 'Across your courses' : 'Unavailable'}</small>
    </>
  )
}

async function InstructorCoursesLoadError() {
  const coursesResult = await listInstructorCourses()
  if (coursesResult.ok) return null
  return <Notice tone="error">{coursesResult.message}</Notice>
}

function CourseCard({ course }: { course: TeachingCourse }) {
  return (
    <article className="instructor-course-card">
      <div className={`instructor-course-top ${course.accent}`}>
        <span>{course.code}</span>
        <span className="instructor-status">{course.status}</span>
      </div>
      <div className="instructor-course-body">
        <div className="eyebrow">{course.programName || course.programId || 'Program'}</div>
        <h3>{course.name}</h3>
        <p className="panel-muted" style={{ margin: '0 0 10px' }}>
          {course.placement}
        </p>
        <div className="instructor-course-meta">
          <span>
            <Users /> {course.students} students
          </span>
          <span>
            <BookOpen /> {course.lessons} lessons
          </span>
        </div>
        {course.completion > 0 ? (
          <>
            <div className="completion-label">
              <span>Content completion</span>
              <strong>{course.completion}%</strong>
            </div>
            <div className="progress">
              <span style={{ width: `${course.completion}%` }} />
            </div>
          </>
        ) : (
          <div className="completion-label">
            <span>Last updated</span>
            <strong>{course.updated}</strong>
          </div>
        )}
        <NavButton className="outline-button course-manage" href={`/instructor/courses/${course.code}`}>
          Manage Course <ArrowRight />
        </NavButton>
      </div>
    </article>
  )
}

async function InstructorCoursesGrid() {
  const coursesResult = await listInstructorCourses()
  if (!coursesResult.ok) {
    return <p className="panel-muted">Assigned courses could not be shown on this overview.</p>
  }

  const dashboardCourses = coursesResult.courses.slice(0, 4)
  if (!dashboardCourses.length) {
    return (
      <div className="courses-empty">
        <BookOpen />
        <h2>No assigned courses</h2>
        <p>When an admin assigns you to a course offering, it will appear here.</p>
        <Link className="button" href="/instructor/courses">
          Open My Courses <ArrowRight />
        </Link>
      </div>
    )
  }

  return (
    <div className="instructor-course-grid">
      {dashboardCourses.map((course) => (
        <CourseCard key={course.offeringId || course.id} course={course} />
      ))}
    </div>
  )
}

function coursesStatFallback(label: string) {
  return (
    <>
      <div>
        <StatValueSkeleton />
        <span>{label}</span>
      </div>
      <Skeleton className="ppc-skeleton-line ppc-skeleton-line-sm" />
    </>
  )
}

function todayInEat(): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Africa/Mogadishu' }).format(new Date())
}

async function upcomingLiveClasses() {
  const result = await listInstructorLiveClasses()
  if (!result.ok) return { ok: false as const, items: [] }
  const today = todayInEat()
  return {
    ok: true as const,
    items: result.items.filter(
      (c) => c.scheduledDate >= today && (c.status === 'scheduled' || c.status === 'live'),
    ),
  }
}

async function MarkingStatFields() {
  const queue = await listInstructorMarkingQueue()
  const total = queue.ok ? queue.items.reduce((t, i) => t + i.pending, 0) : null
  return (
    <div>
      <strong>{total ?? '—'}</strong>
      <span>Waiting to be marked</span>
    </div>
  )
}

async function ClassesStatFields() {
  const classes = await upcomingLiveClasses()
  return (
    <div>
      <strong>{classes.ok ? classes.items.length : '—'}</strong>
      <span>Upcoming live classes</span>
    </div>
  )
}

async function MarkingQueueSection() {
  const queue = await listInstructorMarkingQueue()
  const total = queue.ok ? queue.items.reduce((t, i) => t + i.pending, 0) : 0
  return (
    <>
      <div className="section-heading">
        <div>
          <div className="eyebrow">Requires attention</div>
          <h2>Work to mark</h2>
        </div>
        <span className="results-count">{total} waiting</span>
      </div>
      {!queue.ok ? (
        <p className="panel-muted">{queue.message}</p>
      ) : queue.items.length === 0 ? (
        <p className="panel-muted">You’re all caught up — nothing is waiting to be marked.</p>
      ) : (
        <div className="pending-list">
          {queue.items.slice(0, 6).map((item) => (
            <div className="pending-item" key={item.key}>
              <span className="pending-mark">
                <ClipboardCheck />
              </span>
              <div>
                <strong>{item.title}</strong>
                <span>
                  {item.kind} · {item.courseCode} · {item.detail}
                </span>
              </div>
              <b>{item.pending}</b>
              <Link className="text-link" href={item.href}>
                Mark <ArrowRight />
              </Link>
            </div>
          ))}
        </div>
      )}
    </>
  )
}

async function UpcomingClassesList() {
  const classes = await upcomingLiveClasses()
  if (!classes.ok) return <p className="panel-muted">Your live classes could not be loaded.</p>
  if (classes.items.length === 0) {
    return (
      <p className="panel-muted">
        No live classes scheduled. <Link href="/instructor/live-classes">Schedule one</Link>
      </p>
    )
  }
  return (
    <div className="class-list">
      {classes.items.slice(0, 4).map((item) => (
        <div className="instructor-class" key={item.id}>
          <div className="class-time">
            <strong>{item.scheduledDateLabel}</strong>
            <span>{item.timeLabel}</span>
          </div>
          <div>
            <strong>{item.title}</strong>
            <span>{item.courseCode}</span>
            <small>
              <Users /> {item.studentCount} students
            </small>
          </div>
          <NavButton className="outline-button" href={`/instructor/live-classes/${item.id}`}>
            Open
          </NavButton>
        </div>
      ))}
    </div>
  )
}

async function AttendanceSummary() {
  const result = await listTeachingAttendance()
  if (!result.ok) return <p className="panel-muted">{result.message}</p>
  const courses = result.data.filter((c) => c.sessionsHeld > 0)
  if (courses.length === 0) {
    return <p className="panel-muted">Attendance appears here once you take the register for a class.</p>
  }
  const below = courses.reduce((t, c) => t + c.belowThreshold, 0)
  const unmarked = courses.reduce((t, c) => t + c.unmarked, 0)
  return (
    <>
      {courses.slice(0, 4).map((c) => (
        <div className="progress-metric" key={c.id}>
          <div>
            <span>
              {c.courseCode} attendance · {c.sessionsHeld} class{c.sessionsHeld === 1 ? '' : 'es'}
            </span>
            <strong>{c.averagePercent == null ? '—' : `${c.averagePercent}%`}</strong>
          </div>
          <div className="progress">
            <span style={{ width: `${Math.min(100, c.averagePercent ?? 0)}%` }} />
          </div>
        </div>
      ))}
      <div className="student-callout">
        <strong>
          {below} student{below === 1 ? '' : 's'}
        </strong>
        <span>
          below {ATTENDANCE_THRESHOLD}% attendance{unmarked ? ` · ${unmarked} marks missing` : ''}.
        </span>
        <Link className="text-link" href="/instructor/attendance">
          Open attendance <ArrowRight />
        </Link>
      </div>
    </>
  )
}

/** Shell renders immediately; only live data slots suspend. */
export function InstructorDashboard() {
  const now = new Date()

  return (
    <section className="dashboard-content instructor-content">
      <div className="instructor-welcome">
        <div>
          <div className="eyebrow orange-text">Instructor overview</div>
          <h1>
            {greetingLabel(now)},{' '}
            <Suspense
              fallback={
                <span className="ppc-skeleton ppc-skeleton-inline-name" aria-hidden="true" />
              }
            >
              <InstructorGreetingName />
            </Suspense>
            .
          </h1>
          <p>
            <Suspense
              fallback={
                <span
                  className="ppc-skeleton ppc-skeleton-line ppc-skeleton-line-md ppc-skeleton-welcome-blurb"
                  aria-hidden="true"
                />
              }
            >
              <InstructorWelcomeBlurb />
            </Suspense>
          </p>
        </div>
        <div className="instructor-date">{formatEatGreetingDate(now)}</div>
      </div>

      <Suspense fallback={null}>
        <InstructorCoursesLoadError />
      </Suspense>

      <div className="instructor-stat-grid">
        <div className="instructor-stat">
          <span className="stat-icon navy">
            <BookOpen />
          </span>
          <Suspense fallback={coursesStatFallback('My courses')}>
            <InstructorCoursesStatFields />
          </Suspense>
        </div>

        <div className="instructor-stat">
          <span className="stat-icon blue">
            <Users />
          </span>
          <Suspense fallback={coursesStatFallback('Total students')}>
            <InstructorStudentsStatFields />
          </Suspense>
        </div>

        <div className="instructor-stat">
          <span className="stat-icon orange">
            <ClipboardCheck />
          </span>
          <Suspense fallback={coursesStatFallback('Waiting to be marked')}>
            <MarkingStatFields />
          </Suspense>
        </div>

        <div className="instructor-stat">
          <span className="stat-icon gold">
            <Video />
          </span>
          <Suspense fallback={coursesStatFallback('Upcoming live classes')}>
            <ClassesStatFields />
          </Suspense>
        </div>
      </div>

      <div className="instructor-layout">
        <div className="instructor-primary">
          <section className="dashboard-section instructor-section" aria-labelledby="my-courses-heading">
            <div className="section-heading">
              <div>
                <div className="eyebrow">Teaching activity</div>
                <h2 id="my-courses-heading">My Courses</h2>
                <p className="panel-muted" style={{ margin: '6px 0 0' }}>
                  Manage your assigned courses, learning content, and student activity.
                </p>
              </div>
              <Link className="text-link" href="/instructor/courses">
                View all <ArrowRight />
              </Link>
            </div>

            <Suspense fallback={<InstructorCourseCardsSkeleton count={4} />}>
              <InstructorCoursesGrid />
            </Suspense>
          </section>

          <section className="dashboard-section instructor-section">
            <Suspense fallback={<p className="panel-muted">Loading your marking queue…</p>}>
              <MarkingQueueSection />
            </Suspense>
          </section>
        </div>

        <aside className="instructor-secondary">
          <section className="dashboard-section instructor-section upcoming-classes">
            <div className="section-heading">
              <div>
                <div className="eyebrow">Your schedule</div>
                <h2>Upcoming Classes</h2>
              </div>
              <CalendarDays />
            </div>

            <Suspense fallback={<p className="panel-muted">Loading classes…</p>}>
              <UpcomingClassesList />
            </Suspense>
          </section>

          <section className="dashboard-section instructor-section progress-section">
            <div className="section-heading">
              <div>
                <div className="eyebrow">Student activity</div>
                <h2>Class attendance</h2>
              </div>
              <Users />
            </div>
            <Suspense fallback={<p className="panel-muted">Loading attendance…</p>}>
              <AttendanceSummary />
            </Suspense>
          </section>
        </aside>
      </div>
    </section>
  )
}
