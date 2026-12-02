'use client'

import { ArrowRight, BookOpen, CheckCircle2, Clock3, PlayCircle, Search, UserRound } from 'lucide-react'
import Link from 'next/link'
import { useMemo, useState } from 'react'

import { Notice } from '@/components/shared/notice'
import { CourseCover } from '@/components/student/courses/course-cover'
import {
  STATE_LABEL,
  courseLearningState,
  lessonsLabel,
  pickResumeCourse,
  primaryActionLabel,
  type CourseLearningState,
} from '@/lib/student/course-display'
import type { StudentLearningCourse } from '@/types'

type Filter = 'all' | 'in_progress' | 'not_started' | 'completed'

const FILTERS: Array<{ id: Filter; label: string }> = [
  { id: 'all', label: 'All courses' },
  { id: 'in_progress', label: 'In progress' },
  { id: 'not_started', label: 'Not started' },
  { id: 'completed', label: 'Completed' },
]

function matchesFilter(state: CourseLearningState, filter: Filter) {
  if (filter === 'all') return true
  if (filter === 'not_started') return state === 'not_started' || state === 'no_lessons'
  return state === filter
}

function courseHref(course: StudentLearningCourse) {
  return `/student/courses/${encodeURIComponent(course.courseCode)}`
}

export function StudentCoursesList({
  courses,
  loadError,
}: {
  courses: StudentLearningCourse[]
  loadError?: string | null
}) {
  const [query, setQuery] = useState('')
  const [filter, setFilter] = useState<Filter>('all')

  const withState = useMemo(
    () => courses.map((course) => ({ course, state: courseLearningState(course) })),
    [courses],
  )
  const counts = useMemo(() => {
    const c: Record<Filter, number> = { all: courses.length, in_progress: 0, not_started: 0, completed: 0 }
    for (const { state } of withState) {
      if (state === 'in_progress') c.in_progress += 1
      else if (state === 'completed') c.completed += 1
      else c.not_started += 1
    }
    return c
  }, [withState, courses.length])

  const visible = useMemo(() => {
    const q = query.trim().toLowerCase()
    return withState.filter(({ course, state }) => {
      if (!matchesFilter(state, filter)) return false
      if (!q) return true
      return `${course.title} ${course.courseCode} ${course.instructorName ?? ''}`.toLowerCase().includes(q)
    })
  }, [withState, filter, query])

  const resume = pickResumeCourse(courses)

  return (
    <section className="dashboard-content student-courses-page">
      <header className="student-courses-header">
        <div>
          <p className="eyebrow orange-text">My learning</p>
          <h1>My courses</h1>
          <p>The courses you are taking. Open a course to see its lessons, or continue where you left off.</p>
        </div>
        {courses.length > 3 ? (
          <label className="student-courses-search">
            <Search aria-hidden="true" />
            <input
              type="search"
              placeholder="Search your courses"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              aria-label="Search your courses"
            />
          </label>
        ) : null}
      </header>

      {loadError ? <Notice tone="error">{loadError}</Notice> : null}

      {!loadError && courses.length === 0 ? (
        <div className="student-courses-empty">
          <BookOpen aria-hidden="true" />
          <h2>You have no courses yet</h2>
          <p>
            Your courses appear here once the college registers you for this semester&apos;s classes. If you think
            something is missing, contact the registrar&apos;s office.
          </p>
          <Link className="text-link" href="/student/programs">
            See my program <ArrowRight aria-hidden="true" />
          </Link>
        </div>
      ) : null}

      {!loadError && resume ? <ResumeBanner course={resume} /> : null}

      {!loadError && courses.length > 0 ? (
        <>
          <div className="student-courses-tabs" role="tablist" aria-label="Filter courses">
            {FILTERS.map((f) => (
              <button
                key={f.id}
                type="button"
                role="tab"
                aria-selected={filter === f.id}
                className={filter === f.id ? 'is-active' : undefined}
                onClick={() => setFilter(f.id)}
              >
                {f.label}
                <span>{counts[f.id]}</span>
              </button>
            ))}
          </div>

          {visible.length ? (
            <div className="student-course-grid">
              {visible.map(({ course, state }) => (
                <CourseCard key={course.courseEnrollmentId} course={course} state={state} />
              ))}
            </div>
          ) : (
            <p className="student-courses-none">
              {query ? 'No course matches your search.' : `No ${FILTERS.find((f) => f.id === filter)?.label.toLowerCase()} right now.`}
            </p>
          )}
        </>
      ) : null}
    </section>
  )
}

function ResumeBanner({ course }: { course: StudentLearningCourse }) {
  const state = courseLearningState(course)
  if (state === 'no_lessons') return null
  const started = state === 'in_progress'
  const href = course.continueHref ?? courseHref(course)
  return (
    <section className="student-resume" aria-label={started ? 'Continue learning' : 'Start learning'}>
      <CourseCover
        coverUrl={course.coverUrl}
        courseCode={course.courseCode}
        title={course.title}
        accent={course.accent}
        className="student-resume-cover"
        eager
      />
      <div className="student-resume-body">
        <p className="student-resume-kicker">{started ? 'Continue where you left off' : 'Ready to start'}</p>
        <h2>{course.title}</h2>
        {course.continueLessonTitle ? (
          <p className="student-resume-next">
            <PlayCircle aria-hidden="true" />
            {started ? 'Next lesson:' : 'First lesson:'} <strong>{course.continueLessonTitle}</strong>
          </p>
        ) : null}
        <ProgressLine course={course} />
      </div>
      <Link className="button student-resume-action" href={href}>
        {started ? 'Continue lesson' : 'Start first lesson'} <ArrowRight aria-hidden="true" />
      </Link>
    </section>
  )
}

function ProgressLine({ course }: { course: StudentLearningCourse }) {
  const pct = course.progressPercent ?? 0
  return (
    <div className="student-course-progress">
      <div className="student-course-progress-text">
        <span>
          {course.completedLessonCount} of {lessonsLabel(course.publishedLessonCount)} done
        </span>
        <strong>{pct}%</strong>
      </div>
      <div
        className="student-course-progress-track"
        role="progressbar"
        aria-label={`${course.title} progress`}
        aria-valuenow={pct}
        aria-valuemin={0}
        aria-valuemax={100}
      >
        <i style={{ width: `${pct}%` }} />
      </div>
    </div>
  )
}

function CourseCard({ course, state }: { course: StudentLearningCourse; state: CourseLearningState }) {
  const href = courseHref(course)
  const StateIcon = state === 'completed' ? CheckCircle2 : state === 'in_progress' ? PlayCircle : Clock3
  return (
    <article className={`student-course-card is-${state}`}>
      <Link href={href} className="student-course-card-cover" tabIndex={-1} aria-hidden="true">
        <CourseCover coverUrl={course.coverUrl} courseCode={course.courseCode} title={course.title} accent={course.accent}>
          <span className={`student-course-state is-${state}`}>
            <StateIcon aria-hidden="true" />
            {STATE_LABEL[state]}
          </span>
        </CourseCover>
      </Link>
      <div className="student-course-card-body">
        <p className="student-course-code">
          {course.courseCode}
          {course.credits ? ` · ${course.credits} credits` : ''}
        </p>
        <h2>
          <Link href={href}>{course.title}</Link>
        </h2>
        {course.instructorName ? (
          <p className="student-course-teacher">
            <UserRound aria-hidden="true" /> {course.instructorName}
          </p>
        ) : null}
        {course.shortDescription ? <p className="student-course-blurb">{course.shortDescription}</p> : null}
        <div className="student-course-card-foot">
          {state === 'no_lessons' ? (
            <p className="student-course-soon">Your instructor has not published lessons yet.</p>
          ) : (
            <ProgressLine course={course} />
          )}
          <Link className={state === 'completed' ? 'outline-button' : 'button'} href={state === 'in_progress' && course.continueHref ? course.continueHref : href}>
            {primaryActionLabel(state)}
          </Link>
        </div>
      </div>
    </article>
  )
}
