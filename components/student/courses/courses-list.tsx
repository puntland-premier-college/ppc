'use client'

import { ArrowRight, BookOpen, PlayCircle, Search } from 'lucide-react'
import Link from 'next/link'
import { useMemo, useState } from 'react'

import { Notice } from '@/components/shared/notice'
import { PageHeader } from '@/components/shared/page-header'
import { StatGrid } from '@/components/shared/stat-grid'
import type { StudentLearningCourse } from '@/types'

export function StudentCoursesList({
  courses,
  loadError,
}: {
  courses: StudentLearningCourse[]
  loadError?: string | null
}) {
  const [query, setQuery] = useState('')

  const filtered = useMemo(() => {
    const normalized = query.trim().toLowerCase()
    if (!normalized) return courses
    return courses.filter((course) =>
      `${course.title} ${course.courseCode} ${course.programName ?? ''} ${course.programCode ?? ''} ${course.placement}`
        .toLowerCase()
        .includes(normalized),
    )
  }, [courses, query])

  const withLessons = courses.filter((course) => course.publishedLessonCount > 0).length

  return (
    <section className="dashboard-content programs-page student-courses-page">
      <PageHeader
        className="page-title-row"
        eyebrow="Authorized learning"
        title="My Courses"
        description="Courses you can access through your course enrollments. Program enrollment alone is not enough."
      >
        <div className="search-field compact-search">
          <Search />
          <input
            placeholder="Search courses"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            aria-label="Search enrolled courses"
          />
        </div>
      </PageHeader>

      {loadError ? <Notice tone="error">{loadError}</Notice> : null}

      {!loadError ? (
        <StatGrid
          className="program-summary"
          items={[
            { label: 'Course enrollments', value: courses.length },
            { label: 'With published lessons', value: withLessons },
          ]}
        />
      ) : null}

      {!loadError && filtered.length === 0 ? (
        <div className="program-empty">
          <BookOpen aria-hidden />
          <h2>{courses.length === 0 ? 'No course enrollments yet' : 'No courses found'}</h2>
          <p>
            {courses.length === 0
              ? 'When an administrator enrolls you in a course offering, it will appear here. Being enrolled in a program does not automatically unlock course lessons.'
              : 'Try a different search.'}
          </p>
          <Link className="text-link" href="/student/programs">
            View my programs <ArrowRight />
          </Link>
        </div>
      ) : null}

      {!loadError && filtered.length > 0 ? (
        <div className="enrolled-program-grid">
          {filtered.map((course) => (
            <article className="enrolled-program-card" key={course.courseEnrollmentId}>
              <div className={`enrolled-program-art ${course.accent}`}>
                <span>{course.courseCode}</span>
                <BookOpen aria-hidden />
              </div>
              <div className="enrolled-program-body">
                <div className="program-card-meta">
                  <span>{course.placement}</span>
                  <span className="pill">{course.enrollmentStatus}</span>
                </div>
                <h2>{course.title}</h2>
                <p className="panel-muted student-program-code">
                  {course.programName || course.programCode || 'Program'} · {course.courseCode}
                </p>
                <div className="program-progress-label">
                  <span>Lesson progress</span>
                  <strong>
                    {course.progressPercent == null
                      ? 'Unavailable'
                      : `${course.progressPercent}%`}
                  </strong>
                </div>
                {course.progressPercent == null ? (
                  <div className="progress student-progress-unavailable" aria-hidden="true">
                    <span style={{ width: '0%' }} />
                  </div>
                ) : (
                  <div
                    className="progress"
                    role="progressbar"
                    aria-valuenow={course.progressPercent}
                    aria-valuemin={0}
                    aria-valuemax={100}
                  >
                    <span style={{ width: `${course.progressPercent}%` }} />
                  </div>
                )}
                <div className="program-card-footer">
                  <span>
                    <BookOpen aria-hidden /> {course.publishedLessonCount} published lesson
                    {course.publishedLessonCount === 1 ? '' : 's'}
                  </span>
                  <span>
                    <PlayCircle aria-hidden />{' '}
                    {course.continueLessonTitle ?? 'No lesson in progress'}
                  </span>
                </div>
                <Link className="button continue-button" href={`/student/courses/${course.courseCode}`}>
                  Open course
                </Link>
              </div>
            </article>
          ))}
        </div>
      ) : null}
    </section>
  )
}
