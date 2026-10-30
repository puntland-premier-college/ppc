import { ArrowRight, BookOpen } from 'lucide-react'
import Link from 'next/link'

import { Notice } from '@/components/shared/notice'
import { StudentLearningOutline } from '@/components/student/courses/learning-outline'
import type { StudentCourseOutline, StudentLessonProgress } from '@/types'

function toProgressRecord(
  progressByLesson?: Map<string, StudentLessonProgress>,
): Record<string, StudentLessonProgress> {
  const record: Record<string, StudentLessonProgress> = {}
  if (!progressByLesson) return record
  for (const [id, row] of progressByLesson) {
    record[id] = row
  }
  return record
}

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
      <section className="dashboard-content student-course-learning">
        <Link className="student-learn-back" href="/student/courses">
          ← Back to Courses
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
      <section className="dashboard-content student-course-learning">
        <Notice tone="error">Course content could not be loaded.</Notice>
      </section>
    )
  }

  const { course, modules, lessonNav } = outline
  const progressRecord = toProgressRecord(progressByLesson)
  const progressPercent = course.progressPercent

  return (
    <section className="dashboard-content student-course-learning">
      <header className="student-learn-top student-course-hub-top">
        <div className="student-learn-top-main">
          <Link className="student-learn-back" href="/student/courses">
            ← Back to Courses
          </Link>
          <div className="student-learn-course-meta">
            <span className="student-learn-course-code">
              {course.courseCode}
              {course.programName ? ` · ${course.programName}` : ''}
            </span>
            <h1 className="student-learn-course-title">{course.title}</h1>
            <p className="student-course-hub-meta">
              {course.placement}
              <span aria-hidden> · </span>
              {course.publishedLessonCount} published lesson
              {course.publishedLessonCount === 1 ? '' : 's'}
            </p>
          </div>
        </div>

        <div className="student-learn-top-aside">
          <div className="student-learn-progress">
            <div className="student-learn-progress-label">
              <span>Progress</span>
              <strong>
                {progressPercent == null
                  ? '—'
                  : `${course.completedLessonCount}/${course.publishedLessonCount} · ${progressPercent}%`}
              </strong>
            </div>
            <div className="student-learn-progress-track" aria-hidden>
              <i style={{ width: `${Math.max(0, Math.min(100, progressPercent ?? 0))}%` }} />
            </div>
          </div>
          {course.continueHref ? (
            <Link className="button button-small" href={course.continueHref}>
              Continue learning <ArrowRight />
            </Link>
          ) : null}
        </div>
      </header>

      {course.description ? (
        <p className="student-course-hub-description">{course.description}</p>
      ) : null}

      <div className="student-course-hub-panel">
        <div className="student-course-hub-panel-heading">
          <div className="eyebrow">Course structure</div>
          <h2>Modules & lessons</h2>
        </div>
        <StudentLearningOutline
          modules={modules}
          lessonNav={lessonNav}
          progressByLesson={progressRecord}
        />
      </div>
    </section>
  )
}
