import { ArrowRight, BookOpen, CheckCircle2, Circle } from 'lucide-react'
import Link from 'next/link'

import { Notice } from '@/components/shared/notice'
import { StatGrid } from '@/components/shared/stat-grid'
import { lessonTypeLabel } from '@/lib/learning/content-shared'
import type { StudentCourseOutline, StudentLessonProgress } from '@/types'

export function StudentCourseLearning({
  outline,
  progressByLesson,
  emptyMessage,
}: {
  outline?: StudentCourseOutline | null
  progressByLesson?: Map<string, StudentLessonProgress>
  emptyMessage?: string | null
}) {
  if (emptyMessage) {
    return (
      <section className="dashboard-content course-details-page student-course-learning">
        <Link className="back-course-link" href="/student/courses">
          ← Back to My Courses
        </Link>
        <div className="program-empty">
          <BookOpen aria-hidden />
          <h2>Course unavailable</h2>
          <p>{emptyMessage}</p>
          <Link className="text-link" href="/student/programs">
            View my programs <ArrowRight />
          </Link>
        </div>
      </section>
    )
  }

  if (!outline) {
    return (
      <section className="dashboard-content course-details-page student-course-learning">
        <Notice tone="error">Course content could not be loaded.</Notice>
      </section>
    )
  }

  const { course, modules, lessonNav } = outline
  const progress = progressByLesson ?? new Map()

  return (
    <section className="dashboard-content course-details-page student-course-learning">
      <Link className="back-course-link" href="/student/courses">
        ← Back to My Courses
      </Link>
      <header className="course-details-header">
        <div>
          <div className="eyebrow orange-text">
            {course.courseCode}
            {course.programName ? ` · ${course.programName}` : ''}
          </div>
          <h1>{course.title}</h1>
          <p>
            {course.placement} <span>·</span> {course.publishedLessonCount} published lesson
            {course.publishedLessonCount === 1 ? '' : 's'}
          </p>
        </div>
        {course.continueHref ? (
          <div className="course-header-actions">
            <Link className="button" href={course.continueHref}>
              Continue learning <ArrowRight />
            </Link>
          </div>
        ) : null}
      </header>

      {course.description ? <p className="panel-muted">{course.description}</p> : null}

      <StatGrid
        className="course-stat-grid"
        items={[
          { label: 'Modules', value: modules.length },
          { label: 'Published lessons', value: course.publishedLessonCount },
          { label: 'Completed', value: course.completedLessonCount },
          {
            label: 'Progress',
            value: course.progressPercent == null ? '—' : `${course.progressPercent}%`,
          },
        ]}
      />

      <section className="course-content-panel">
        <div className="course-content-heading">
          <div>
            <div className="eyebrow">Course structure</div>
            <h2>Modules & lessons</h2>
            <p>Only published lessons you are enrolled to access are listed.</p>
          </div>
        </div>

        {modules.length === 0 ? (
          <div className="lesson-empty">
            <strong>No published lessons yet</strong>
            <span>
              Your enrollment is recognized, but this course does not have published student
              content yet.
            </span>
          </div>
        ) : (
          <div className="module-list">
            {modules.map((module) => (
              <article className="module-card" key={module.id}>
                <div className="module-heading student-module-heading">
                  <span className="module-number">Module {module.sortOrder}</span>
                  <span className="module-title">{module.title}</span>
                  <span className="module-count">
                    {module.lessons.length} lesson{module.lessons.length === 1 ? '' : 's'}
                  </span>
                </div>
                {module.description ? (
                  <p className="panel-muted content-module-description">{module.description}</p>
                ) : null}
                <div className="lesson-list">
                  {module.lessons.map((lesson) => {
                    const lessonProgress = progress.get(lesson.id)
                    const done = lessonProgress?.status === 'completed'
                    const href =
                      lessonNav.find((item) => item.id === lesson.id)?.href ??
                      `/student/courses/${course.courseCode}/lessons/${lesson.id}`
                    return (
                      <Link className="lesson-row student-lesson-link" href={href} key={lesson.id}>
                        <span className="lesson-type-icon" aria-hidden>
                          {done ? <CheckCircle2 /> : <Circle />}
                        </span>
                        <div className="lesson-copy">
                          <strong>{lesson.title}</strong>
                          <span>
                            {lessonTypeLabel(lesson.lessonType)}
                            {done
                              ? ' · Completed'
                              : lessonProgress?.status === 'in_progress'
                                ? ' · In progress'
                                : ' · Not started'}
                          </span>
                        </div>
                        <span className="text-link">Open</span>
                      </Link>
                    )
                  })}
                </div>
              </article>
            ))}
          </div>
        )}
      </section>
    </section>
  )
}
