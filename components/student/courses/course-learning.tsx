import { ArrowLeft, ArrowRight, BookOpen, CalendarDays, CheckCircle2, Clock3, GraduationCap, Languages, Layers, UserRound } from 'lucide-react'
import Link from 'next/link'
import type { ReactNode } from 'react'

import { Notice } from '@/components/shared/notice'
import { CourseCover } from '@/components/student/courses/course-cover'
import { StudentLearningOutline } from '@/components/student/courses/learning-outline'
import {
  STATE_LABEL,
  academicTitleLabel,
  courseLearningState,
  courseTypeLabel,
  lessonsLabel,
  levelLabel,
} from '@/lib/student/course-display'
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
      <section className="dashboard-content student-course-page">
        <Link className="student-course-back" href="/student/courses">
          <ArrowLeft aria-hidden="true" /> My courses
        </Link>
        <div className="student-courses-empty">
          <BookOpen aria-hidden="true" />
          <h2>This course is not available to you</h2>
          <p>
            You are not registered for this course, or it is no longer running. Go back to your courses, or contact
            the registrar&apos;s office if you think this is a mistake.
          </p>
          <Link className="text-link" href="/student/courses">
            Back to my courses <ArrowRight aria-hidden="true" />
          </Link>
        </div>
      </section>
    )
  }

  if (!outline) {
    return (
      <section className="dashboard-content student-course-page">
        <Notice tone="error">This course could not be loaded. Please refresh the page.</Notice>
      </section>
    )
  }

  const { course, modules, lessonNav } = outline
  const progressRecord = toProgressRecord(progressByLesson)
  const state = courseLearningState(course)
  const pct = course.progressPercent ?? 0
  const firstLessonHref = lessonNav[0]?.href ?? null
  const actionHref = state === 'in_progress' ? course.continueHref : firstLessonHref
  const moduleCount = modules.length

  const facts: Array<{ icon: ReactNode; label: string; value: string }> = []
  if (course.instructorName) {
    facts.push({
      icon: <UserRound aria-hidden="true" />,
      label: 'Instructor',
      value: [academicTitleLabel(course.instructorTitle), course.instructorName].filter(Boolean).join(' · '),
    })
  }
  facts.push({ icon: <CalendarDays aria-hidden="true" />, label: 'Semester', value: course.placement })
  if (course.credits) facts.push({ icon: <GraduationCap aria-hidden="true" />, label: 'Credits', value: String(course.credits) })
  const levelBits = [levelLabel(course.level), courseTypeLabel(course.courseType)].filter(Boolean).join(' · ')
  if (levelBits) facts.push({ icon: <Layers aria-hidden="true" />, label: 'Level', value: levelBits })
  if (course.durationWeeks) facts.push({ icon: <Clock3 aria-hidden="true" />, label: 'Duration', value: `${course.durationWeeks} weeks` })
  if (course.language) facts.push({ icon: <Languages aria-hidden="true" />, label: 'Language', value: course.language })

  return (
    <section className="dashboard-content student-course-page">
      <Link className="student-course-back" href="/student/courses">
        <ArrowLeft aria-hidden="true" /> My courses
      </Link>

      <header className="student-course-hero">
        <CourseCover
          coverUrl={course.coverUrl}
          courseCode={course.courseCode}
          title={course.title}
          accent={course.accent}
          className="student-course-hero-cover"
        eager
        />
        <div className="student-course-hero-body">
          <p className="student-course-code">
            {course.courseCode}
            {course.programName ? ` · ${course.programName}` : ''}
          </p>
          <h1>{course.title}</h1>
          {course.shortDescription ? <p className="student-course-hero-blurb">{course.shortDescription}</p> : null}
          <ul className="student-course-hero-stats">
            <li>
              <BookOpen aria-hidden="true" /> {moduleCount} module{moduleCount === 1 ? '' : 's'}
            </li>
            <li>
              <Layers aria-hidden="true" /> {lessonsLabel(course.publishedLessonCount)}
            </li>
            <li className={`is-${state}`}>
              {state === 'completed' ? <CheckCircle2 aria-hidden="true" /> : <Clock3 aria-hidden="true" />}{' '}
              {STATE_LABEL[state]}
            </li>
          </ul>
        </div>
        <aside className="student-course-hero-action">
          {state === 'no_lessons' ? (
            <p className="student-course-soon">
              Your instructor has not published lessons yet. Check back soon.
            </p>
          ) : (
            <>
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
                  aria-label="Course progress"
                  aria-valuenow={pct}
                  aria-valuemin={0}
                  aria-valuemax={100}
                >
                  <i style={{ width: `${pct}%` }} />
                </div>
              </div>
              {actionHref ? (
                <Link className="button student-course-hero-button" href={actionHref}>
                  {state === 'in_progress' ? 'Continue lesson' : state === 'completed' ? 'Review from the start' : 'Start first lesson'}
                  <ArrowRight aria-hidden="true" />
                </Link>
              ) : null}
              {state === 'in_progress' && course.continueLessonTitle ? (
                <p className="student-course-next">
                  Next: <strong>{course.continueLessonTitle}</strong>
                </p>
              ) : null}
            </>
          )}
        </aside>
      </header>

      <div className="student-course-layout">
        <section className="student-course-content" aria-labelledby="course-content-title">
          <div className="student-course-section-head">
            <h2 id="course-content-title">Course content</h2>
            <p>
              {moduleCount} module{moduleCount === 1 ? '' : 's'} · {lessonsLabel(course.publishedLessonCount)}. Work
              through the lessons in order; a tick shows what you have finished.
            </p>
          </div>
          <StudentLearningOutline modules={modules} lessonNav={lessonNav} progressByLesson={progressRecord} />
        </section>

        <aside className="student-course-about">
          {course.description ? (
            <section>
              <h2>About this course</h2>
              <p className="student-course-description">{course.description}</p>
            </section>
          ) : null}
          <section>
            <h2>Course details</h2>
            <dl className="student-course-facts">
              {facts.map((f) => (
                <div key={f.label}>
                  <dt>
                    {f.icon} {f.label}
                  </dt>
                  <dd>{f.value}</dd>
                </div>
              ))}
            </dl>
          </section>
        </aside>
      </div>
    </section>
  )
}
