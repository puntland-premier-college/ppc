import { ArrowRight, BookOpen, CalendarDays, ClipboardCheck, Users, Video } from 'lucide-react'
import Link from 'next/link'
import { Suspense } from 'react'

import { NavButton } from '@/components/shared/nav-button'
import { Notice } from '@/components/shared/notice'
import { Skeleton, StatValueSkeleton } from '@/components/shared/skeleton'
import { InstructorCourseCardsSkeleton } from '@/components/shared/skeletons'
import { pendingGrading } from '@/data/assessments'
import { resolveCourseName } from '@/data/resolve'
import { instructorUpcomingClasses } from '@/data/schedule'
import { getPortalSession } from '@/lib/auth/access'
import { listInstructorCourses } from '@/lib/instructor/courses'
import type { TeachingCourse } from '@/types'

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

function greetingLabel(now: Date) {
  const hour = now.getHours()
  if (hour < 12) return 'Good morning'
  if (hour < 17) return 'Good afternoon'
  return 'Good evening'
}

function formatGreetingDate(now: Date) {
  return `${WEEKDAYS[now.getDay()]}, ${now.getDate()} ${MONTHS[now.getMonth()]} ${now.getFullYear()}`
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

/** Shell renders immediately; only live course-backed slots suspend. */
export function InstructorDashboard() {
  const now = new Date()
  const samplePendingCount = pendingGrading.reduce((sum, item) => sum + item.pending, 0)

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
        <div className="instructor-date">{formatGreetingDate(now)}</div>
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
          <div>
            <strong>{samplePendingCount}</strong>
            <span>Pending assignments</span>
          </div>
          <small>Sample — not live</small>
        </div>

        <div className="instructor-stat">
          <span className="stat-icon gold">
            <Video />
          </span>
          <div>
            <strong>{instructorUpcomingClasses.length}</strong>
            <span>Upcoming classes</span>
          </div>
          <small>Sample — not live</small>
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
            <div className="section-heading">
              <div>
                <div className="eyebrow">Requires attention</div>
                <h2>Pending Work</h2>
              </div>
              <span className="results-count">{samplePendingCount} submissions</span>
            </div>
            <p className="panel-muted student-sample-note">
              Sample grading queue — not live database submissions.
            </p>
            <div className="pending-list">
              {pendingGrading.map((item) => (
                <div className="pending-item" key={item.assignmentId}>
                  <span className="pending-mark">
                    <ClipboardCheck />
                  </span>
                  <div>
                    <strong>{item.activity}</strong>
                    <span>
                      {resolveCourseName(item.courseCode)} · {item.due}
                    </span>
                  </div>
                  <b>{item.pending}</b>
                  <Link className="text-link" href={`/instructor/assignments/${item.assignmentId}`}>
                    Review <ArrowRight />
                  </Link>
                </div>
              ))}
            </div>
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
            <p className="panel-muted student-sample-note">
              Sample schedule — not live database events.
            </p>
            <div className="class-list">
              {instructorUpcomingClasses.map((item) => (
                <div className="instructor-class" key={item.liveClassId}>
                  <div className="class-time">
                    <strong>{item.date.split(' · ')[0]}</strong>
                    <span>{item.date.split(' · ')[1]}</span>
                  </div>
                  <div>
                    <strong>{item.title}</strong>
                    <span>{resolveCourseName(item.courseCode)}</span>
                    <small>
                      <Users /> {item.students} students
                    </small>
                  </div>
                  <NavButton className="outline-button" href={`/instructor/live-classes/${item.liveClassId}`}>
                    {item.action}
                  </NavButton>
                </div>
              ))}
            </div>
          </section>

          <section className="dashboard-section instructor-section progress-section">
            <div className="section-heading">
              <div>
                <div className="eyebrow">Student activity</div>
                <h2>Student Progress</h2>
              </div>
              <Users />
            </div>
            <p className="panel-muted student-sample-note">
              Sample metrics — live progress is not connected yet.
            </p>
            <div className="progress-metric">
              <div>
                <span>Average course completion</span>
                <strong>72%</strong>
              </div>
              <div className="progress">
                <span style={{ width: '72%' }} />
              </div>
            </div>
            <div className="progress-metric">
              <div>
                <span>Active students this week</span>
                <strong>164 / 197</strong>
              </div>
              <div className="progress">
                <span style={{ width: '83%' }} />
              </div>
            </div>
            <div className="student-callout">
              <strong>18 students</strong>
              <span>may be falling behind across 3 courses.</span>
              <Link className="text-link" href="/instructor/students">
                View students <ArrowRight />
              </Link>
            </div>
          </section>
        </aside>
      </div>
    </section>
  )
}
