'use client'

import Link from 'next/link'
import { useState } from 'react'

import { AssignInstructorModal } from '@/components/admin/courses/assign-instructor-modal'
import { CourseFormModal } from '@/components/admin/courses/course-form-modal'
import { Modal } from '@/components/shared/modal'
import { Notice } from '@/components/shared/notice'
import { StatGrid } from '@/components/shared/stat-grid'
import { StatusBadge } from '@/components/shared/status-badge'
import { getCoursePreview } from '@/data/courses'
import { resolveInstructorRecord, resolveProgramName } from '@/data/resolve'
import { students } from '@/data/students'
import { getInitials } from '@/lib/format'
import type { Course } from '@/types'

export function AdminCourseDetails({ course }: { course: Course }) {
  const instructor = resolveInstructorRecord(course.instructorId)
  const programName = resolveProgramName(course.programId)
  const coursePreviewModules = getCoursePreview(course.code)
  const [edit, setEdit] = useState(false)
  const [assign, setAssign] = useState(false)
  const [archive, setArchive] = useState(false)
  const [notice, setNotice] = useState('')
  return (
    <>
      <section className="dashboard-content course-admin-details">
        <Link className="back-course-link" href="/admin/courses">
          ← Back to Courses
        </Link>
        <header className="admin-student-detail-header">
          <div className="admin-student-identity">
            <span className="course-code-large">{course.code}</span>
            <div>
              <div className="eyebrow orange-text">Course profile</div>
              <h1>{course.name}</h1>
              <p>
                {course.code} · {programName} · {course.placement}
              </p>
              <StatusBadge status={course.status} />
            </div>
          </div>
          <div className="admin-course-actions">
            <button className="outline-button" onClick={() => setEdit(true)}>
              Edit Course
            </button>
            <button className="outline-button" onClick={() => setAssign(true)}>
              Assign Instructor
            </button>
            <button className="button" onClick={() => setArchive(true)}>
              Archive Course
            </button>
          </div>
        </header>
        {notice && <Notice>{notice}</Notice>}
        <StatGrid
          className="student-admin-stats course-detail-stats"
          items={[
            { label: 'Students', value: course.students },
            { label: 'Lessons', value: course.lessons },
            { label: 'Assignments', value: course.assignments },
            { label: 'Live Classes', value: course.liveClasses },
            { label: 'Course Progress', value: <>{course.progress}%</> },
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
                  <strong>{programName}</strong>
                </div>
                <div>
                  <span>Academic placement</span>
                  <strong>{course.placement}</strong>
                </div>
                <div>
                  <span>Instructor</span>
                  <strong>{instructor?.name || 'No instructor assigned'}</strong>
                </div>
                <div>
                  <span>Department</span>
                  <strong>{course.department}</strong>
                </div>
              </div>
            </section>
            <section className="admin-panel">
              <div className="section-heading">
                <div>
                  <div className="eyebrow">Course content preview</div>
                  <h2>Content Preview</h2>
                </div>
                <button className="text-link">View Content</button>
              </div>
              {coursePreviewModules.map((module) => (
                <div className="course-content-module" key={module.id}>
                  <div className="content-module-heading">
                    <strong>{module.name}</strong>
                    <span>{module.lessons.length} lessons</span>
                  </div>
                  {module.lessons.map((lesson) => (
                    <div className="course-lesson-row" key={lesson.id}>
                      <span className="lesson-dot" />
                      <span>{lesson.name}</span>
                      <StatusBadge status={lesson.status} />
                    </div>
                  ))}
                </div>
              ))}
            </section>
          </div>
          <aside>
            <section className="admin-panel">
              <div className="eyebrow">Instructor assignment</div>
              <h2>{instructor?.name || 'No instructor assigned'}</h2>
              {instructor ? (
                <p className="panel-muted">
                  {instructor ? `${instructor.id} · ${instructor.department} · ${instructor.courses} assigned courses` : course.department}
                </p>
              ) : (
                <>
                  <p className="panel-muted">Assign an instructor to this course.</p>
                  <button className="button" onClick={() => setAssign(true)}>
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
              {students.slice(0, 3).map((student) => (
                <div className="course-student-row" key={student.id}>
                  <span className="student-avatar">{getInitials(student.name)}</span>
                  <div>
                    <strong>{student.name}</strong>
                    <span>
                      {student.id} · {student.progress}% progress
                    </span>
                  </div>
                  <StatusBadge status={student.status} />
                </div>
              ))}
            </section>
          </aside>
        </div>
        {edit && (
          <CourseFormModal
            course={course}
            onClose={() => setEdit(false)}
            onSaved={() => {
              setEdit(false)
              setNotice('Course updated successfully.')
            }}
          />
        )}
        {assign && (
          <AssignInstructorModal
            course={course}
            onClose={() => setAssign(false)}
            onSaved={() => {
              setAssign(false)
              setNotice('Instructor assigned successfully.')
            }}
          />
        )}
        {archive && (
          <Modal onClose={() => setArchive(false)}>
            <div className="eyebrow orange-text">Course status</div>
            <h2>Archive this course?</h2>
            <p className="modal-muted">Students will no longer see this course as an active course.</p>
            <div className="modal-actions">
              <button className="outline-button" onClick={() => setArchive(false)}>
                Cancel
              </button>
              <button
                className="button"
                onClick={() => {
                  setArchive(false)
                  setNotice('Course archived successfully.')
                }}
              >
                Archive Course
              </button>
            </div>
          </Modal>
        )}
      </section>
    </>
  )
}
