'use client'

import Link from 'next/link'

import { CourseContentEditor } from '@/components/shared/learning/course-content-editor'
import { Notice } from '@/components/shared/notice'
import { StatGrid } from '@/components/shared/stat-grid'
import { summarizeLearningContent } from '@/lib/learning/content-shared'
import type { LearningModule, TeachingCourse } from '@/types'

export function InstructorCourseContent({
  course,
  modules,
  contentError,
}: {
  course: TeachingCourse
  modules: LearningModule[]
  contentError?: string | null
}) {
  const summary = summarizeLearningContent(modules)
  const programLabel = course.programName || course.programId || 'Program'

  return (
    <section className="dashboard-content instructor-content course-details-page">
      <Link className="back-course-link" href="/instructor/courses">
        ← Back to My Courses
      </Link>
      <header className="course-details-header">
        <div>
          <div className="eyebrow orange-text">
            {course.code} · {programLabel}
          </div>
          <h1>{course.name}</h1>
          <p>
            {course.placement} <span>·</span> {course.students} enrolled students
          </p>
        </div>
      </header>
      <nav className="course-tabs" aria-label="Course sections">
        <button type="button" className="active">
          Content
        </button>
      </nav>
      {contentError ? <Notice tone="error">{contentError}</Notice> : null}
      <StatGrid
        className="course-stat-grid"
        items={[
          { label: 'Total Students', value: course.students },
          { label: 'Total Modules', value: summary.moduleCount },
          { label: 'Total Lessons', value: summary.lessonCount },
          { label: 'Published Lessons', value: summary.publishedCount },
          { label: 'Draft Lessons', value: summary.draftCount },
        ]}
      />
      <CourseContentEditor
        courseId={course.id}
        courseCode={course.code}
        modules={modules}
        loadError={contentError}
        variant="instructor"
      />
    </section>
  )
}
