'use client'

import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { useState, useTransition } from 'react'

import { AssignInstructorModal } from '@/components/admin/courses/assign-instructor-modal'
import { CourseFormModal } from '@/components/admin/courses/course-form-modal'
import { CourseContentEditor } from '@/components/shared/learning/course-content-editor'
import { Modal } from '@/components/shared/modal'
import { Notice } from '@/components/shared/notice'
import { StatGrid } from '@/components/shared/stat-grid'
import { StatusBadge } from '@/components/shared/status-badge'
import {
  mapCourseLevelLabel,
  mapCourseTypeLabel,
} from '@/lib/admin/course-catalog-fields'
import { updateCourse } from '@/lib/admin/course-actions'
import type { CourseFormOptions } from '@/lib/admin/courses'
import { summarizeLearningContent } from '@/lib/learning/content-shared'
import type { Course, LearningModule } from '@/types'

export function AdminCourseDetails({
  course,
  options,
  modules,
  contentError,
}: {
  course: Course
  options: CourseFormOptions
  modules: LearningModule[]
  contentError?: string | null
}) {
  const router = useRouter()
  const [pending, startTransition] = useTransition()
  const [edit, setEdit] = useState(false)
  const [assign, setAssign] = useState(false)
  const [archive, setArchive] = useState(false)
  const [notice, setNotice] = useState<{ text: string; tone: 'success' | 'error' } | null>(null)
  const contentSummary = summarizeLearningContent(modules)

  function handleArchive() {
    const formData = new FormData()
    formData.set('code', course.code)
    formData.set('name', course.name)
    formData.set('description', course.description || '')
    formData.set('credits', course.credits != null ? String(course.credits) : '')
    formData.set('status', 'Archived')

    startTransition(async () => {
      const result = await updateCourse(formData)
      if (!result.ok) {
        setNotice({ tone: 'error', text: result.message })
        setArchive(false)
        return
      }
      setArchive(false)
      setNotice({ tone: 'success', text: result.message })
      router.refresh()
    })
  }

  return (
    <>
      <section className="dashboard-content course-admin-details">
        <Link className="back-course-link" href="/admin/courses">
          ← Back to Courses
        </Link>
        <header className="admin-student-detail-header">
          <div className="admin-student-identity">
            {course.thumbnailUrl ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={course.thumbnailUrl}
                alt=""
                className="course-detail-thumbnail"
              />
            ) : (
              <span className="course-code-large">{course.code}</span>
            )}
            <div>
              <div className="eyebrow orange-text">Course profile</div>
              <h1>{course.name}</h1>
              <p>
                {course.code} · {mapCourseLevelLabel(course.level)} ·{' '}
                {mapCourseTypeLabel(course.courseType)} · {course.programName || '—'}
              </p>
              <StatusBadge status={course.status === 'Draft' ? 'Inactive' : course.status} />
            </div>
          </div>
          <div className="admin-course-actions">
            <button
              className="outline-button"
              type="button"
              onClick={() => {
                setEdit(true)
                setNotice(null)
              }}
            >
              Edit Course
            </button>
            <button
              className="outline-button"
              type="button"
              onClick={() => {
                setAssign(true)
                setNotice(null)
              }}
            >
              Assign Instructor
            </button>
            <button
              className="button"
              type="button"
              disabled={pending || course.status === 'Archived'}
              onClick={() => setArchive(true)}
            >
              Archive Course
            </button>
          </div>
        </header>
        {notice ? <Notice tone={notice.tone}>{notice.text}</Notice> : null}
        <StatGrid
          className="student-admin-stats course-detail-stats"
          items={[
            { label: 'Students', value: String(course.students) },
            { label: 'Modules', value: String(contentSummary.moduleCount) },
            { label: 'Lessons', value: String(contentSummary.lessonCount) },
            { label: 'Published', value: String(contentSummary.publishedCount) },
            { label: 'Credits', value: course.credits != null ? String(course.credits) : '—' },
          ]}
        />
        <div className="course-detail-grid">
          <div>
            <section className="admin-panel">
              <div className="eyebrow">Course overview</div>
              <h2>Course Overview</h2>
              <div className="course-meta-grid">
                <div>
                  <span>Program</span>
                  <strong>{course.programName || '—'}</strong>
                </div>
                <div>
                  <span>Level</span>
                  <strong>{mapCourseLevelLabel(course.level)}</strong>
                </div>
                <div>
                  <span>Type</span>
                  <strong>{mapCourseTypeLabel(course.courseType)}</strong>
                </div>
                <div>
                  <span>Language</span>
                  <strong>{course.language || '—'}</strong>
                </div>
                <div>
                  <span>Duration</span>
                  <strong>
                    {course.durationWeeks != null ? `${course.durationWeeks} weeks` : '—'}
                  </strong>
                </div>
                <div>
                  <span>Academic placement</span>
                  <strong>{course.placement}</strong>
                </div>
                <div>
                  <span>Instructor</span>
                  <strong>{course.instructorName || 'No instructor assigned'}</strong>
                </div>
                <div>
                  <span>Status</span>
                  <strong>{course.status === 'Draft' ? 'Inactive' : course.status}</strong>
                </div>
              </div>
              {course.shortDescription ? (
                <p className="panel-muted">
                  <strong>Summary:</strong> {course.shortDescription}
                </p>
              ) : null}
              {course.description ? <p className="panel-muted">{course.description}</p> : null}
            </section>
            <CourseContentEditor
              courseId={course.id}
              courseCode={course.code}
              modules={modules}
              loadError={contentError}
              variant="admin"
            />
          </div>
          <aside>
            <section className="admin-panel">
              <div className="eyebrow">Instructor assignment</div>
              <h2>{course.instructorName || 'No instructor assigned'}</h2>
              {course.instructorId ? (
                <p className="panel-muted">
                  {course.instructorId} · {course.placement}
                </p>
              ) : (
                <>
                  <p className="panel-muted">Assign an instructor to create a course offering.</p>
                  <button className="button" type="button" onClick={() => setAssign(true)}>
                    Assign Instructor
                  </button>
                </>
              )}
            </section>
            <section className="admin-panel">
              <div className="section-heading">
                <div>
                  <div className="eyebrow">Students in course</div>
                  <h2>Enrolled Students</h2>
                </div>
                <Link className="text-link" href="/admin/students">
                  View All Students
                </Link>
              </div>
              <p className="panel-muted">
                {course.students > 0
                  ? `${course.students} student${course.students === 1 ? '' : 's'} enrolled or completed via course offerings.`
                  : 'No students are enrolled in offerings for this course yet.'}
              </p>
            </section>
          </aside>
        </div>
        {edit ? (
          <CourseFormModal
            course={course}
            options={options}
            onClose={() => setEdit(false)}
            onSaved={(result) => {
              setEdit(false)
              setNotice({ tone: 'success', text: result.message })
            }}
          />
        ) : null}
        {assign ? (
          <AssignInstructorModal
            course={course}
            options={options}
            onClose={() => setAssign(false)}
            onSaved={(result) => {
              setAssign(false)
              setNotice({ tone: 'success', text: result.message })
            }}
          />
        ) : null}
        {archive ? (
          <Modal onClose={pending ? () => undefined : () => setArchive(false)}>
            <div className="eyebrow orange-text">Course status</div>
            <h2>Archive this course?</h2>
            <p className="modal-muted">
              This will set {course.name} status to Archived in the database. Existing offerings are not removed.
            </p>
            <div className="modal-actions">
              <button className="outline-button" type="button" disabled={pending} onClick={() => setArchive(false)}>
                Cancel
              </button>
              <button className="button" type="button" disabled={pending} onClick={handleArchive}>
                {pending ? 'Archiving…' : 'Archive Course'}
              </button>
            </div>
          </Modal>
        ) : null}
      </section>
    </>
  )
}
