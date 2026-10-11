'use client'

import { BookOpen, ClipboardCheck, Settings, Video } from 'lucide-react'
import Link from 'next/link'
import { useState } from 'react'

import { Modal } from '@/components/shared/modal'
import { StatGrid } from '@/components/shared/stat-grid'
import { StatusBadge } from '@/components/shared/status-badge'
import { getCourseModules } from '@/data/courses'
import { resolveProgramName } from '@/data/resolve'
import type { CourseModule, TeachingCourse } from '@/types'

export function InstructorCourseContent({ course }: { course: TeachingCourse }) {
  const courseModules = getCourseModules(course.code)
  const programName = resolveProgramName(course.programId)
  const [openModules, setOpenModules] = useState<number[]>([1, 2])
  const [modal, setModal] = useState<'module' | 'lesson' | 'settings' | 'preview' | null>(null)
  const [createdModule, setCreatedModule] = useState(false)
  const [createdLesson, setCreatedLesson] = useState(false)
  const toggleModule = (number: number) =>
    setOpenModules((current) => (current.includes(number) ? current.filter((item) => item !== number) : [...current, number]))
  const totalLessons = courseModules.reduce((sum, module) => sum + module.lessons.length, 0) + (createdLesson ? 1 : 0)
  const published = courseModules.reduce((sum, module) => sum + module.lessons.filter((lesson) => lesson.status === 'Published').length, 0)
  const modules: CourseModule[] = createdModule
    ? [
        ...courseModules,
        {
          id: `${course.code}-M-new`,
          courseCode: course.code,
          number: courseModules.length + 1,
          title: 'New Module',
          lessons: [],
        },
      ]
    : courseModules
  return (
    <>
      <section className="dashboard-content instructor-content course-details-page">
        <Link className="back-course-link" href="/instructor/courses">
          ← Back to My Courses
        </Link>
        <header className="course-details-header">
          <div>
            <div className="eyebrow orange-text">
              {course.code} · {programName}
            </div>
            <h1>{course.name}</h1>
            <p>
              {course.placement} <span>·</span> {course.students} enrolled students
            </p>
          </div>
          <div className="course-header-actions">
            <button className="outline-button" onClick={() => setModal('settings')}>
              <Settings /> Course Settings
            </button>
            <button className="outline-button" onClick={() => setModal('preview')}>
              <Video /> Preview Course
            </button>
          </div>
        </header>
        <nav className="course-tabs" aria-label="Course sections">
          <button>Overview</button>
          <button className="active">Content</button>
          <button>Assignments</button>
          <button>Students</button>
          <button>Grades</button>
        </nav>
        <StatGrid
          className="course-stat-grid"
          items={[
            { label: 'Total Students', value: course.students },
            { label: 'Total Modules', value: modules.length },
            { label: 'Total Lessons', value: totalLessons },
            { label: 'Published Lessons', value: published },
            { label: 'Draft Lessons', value: totalLessons - published },
          ]}
        />
        <section className="course-content-panel">
          <div className="course-content-heading">
            <div>
              <div className="eyebrow">Course structure</div>
              <h2>Course Content</h2>
              <p>Organize your course into modules and lessons.</p>
            </div>
            <button className="button" onClick={() => setModal('module')}>
              + Add Module
            </button>
          </div>
          <div className="module-list">
            {modules.map((module) => (
              <article className="module-card" key={module.id}>
                <button
                  className="module-heading"
                  onClick={() => toggleModule(module.number)}
                  aria-expanded={openModules.includes(module.number)}
                >
                  <span className="module-chevron">{openModules.includes(module.number) ? '⌄' : '›'}</span>
                  <span className="module-number">Module {module.number}</span>
                  <span className="module-title">{module.title}</span>
                  <span className="module-count">{module.lessons.length} lessons</span>
                  <span className="module-status">{module.lessons.length ? 'Active' : 'Empty'}</span>
                </button>
                {openModules.includes(module.number) && (
                  <div className="lesson-list">
                    {module.lessons.length ? (
                      module.lessons.map((lesson) => (
                        <div className="lesson-row" key={lesson.id}>
                          <span className="lesson-type-icon">
                            {lesson.type === 'Video' ? <Video /> : lesson.type === 'Quiz' ? <ClipboardCheck /> : <BookOpen />}
                          </span>
                          <div className="lesson-copy">
                            <strong>{lesson.title}</strong>
                            <span>
                              {lesson.type} · {lesson.duration} · Updated {lesson.updated}
                            </span>
                          </div>
                          <StatusBadge variant="lesson-status" status={lesson.status} />
                          <button className="text-link">Edit</button>
                          <button className="more-button" aria-label={`More options for ${lesson.title}`}>
                            •••
                          </button>
                        </div>
                      ))
                    ) : (
                      <div className="lesson-empty">
                        <strong>No lessons yet</strong>
                        <span>Add your first lesson to this module.</span>
                      </div>
                    )}
                    <button className="add-lesson-button" onClick={() => setModal('lesson')}>
                      + Add Lesson
                    </button>
                  </div>
                )}
              </article>
            ))}
          </div>
        </section>
      </section>
      {modal && (
        <Modal onClose={() => setModal(null)} showClose closeOnBackdrop labelledBy="course-modal-title">
          {modal === 'preview' ? (
            <>
              <div className="eyebrow orange-text">Student preview</div>
              <h2 id="course-modal-title">{course.name}</h2>
              <p className="modal-muted">This is a preview of how the course will appear to students.</p>
              <div className="preview-course">
                <span>
                  {course.code} · {course.students} students
                </span>
                <h3>Build your programming foundation.</h3>
                <p>Explore five modules covering concepts, variables, control flow, and functions.</p>
                <button className="button" onClick={() => setModal(null)}>
                  Close Preview
                </button>
              </div>
            </>
          ) : modal === 'settings' ? (
            <>
              <div className="eyebrow orange-text">Course administration</div>
              <h2 id="course-modal-title">Course Settings</h2>
              <div className="course-form-grid">
                <label>
                  Course title
                  <input defaultValue={course.name} />
                </label>
                <label>
                  Course code
                  <input defaultValue={course.code} />
                </label>
                <label>
                  Program
                  <input defaultValue={programName} />
                </label>
                <label>
                  Semester
                  <input defaultValue={course.placement} />
                </label>
                <label className="full-field">
                  Description
                  <textarea defaultValue="A practical introduction to programming concepts and problem solving." />
                </label>
                <label>
                  Status
                  <select defaultValue={course.status}>
                    <option>Active</option>
                    <option>Draft</option>
                    <option>Completed</option>
                    <option>Archived</option>
                  </select>
                </label>
              </div>
              <div className="modal-actions">
                <button className="outline-button" onClick={() => setModal(null)}>
                  Cancel
                </button>
                <button className="button" onClick={() => setModal(null)}>
                  Save Changes
                </button>
              </div>
            </>
          ) : (
            <>
              <div className="eyebrow orange-text">Course content</div>
              <h2 id="course-modal-title">{modal === 'module' ? 'Add Module' : 'Add Lesson'}</h2>
              <div className="course-form-grid">
                <label>
                  {modal === 'module' ? 'Module title' : 'Lesson title'}
                  <input placeholder={modal === 'module' ? 'e.g. Introduction to Programming' : 'e.g. Functions in practice'} />
                </label>
                <label>
                  {modal === 'module' ? 'Module order' : 'Lesson type'}
                  {modal === 'module' ? (
                    <input type="number" defaultValue={modules.length + 1} />
                  ) : (
                    <select defaultValue="Video Lesson">
                      <option>Video Lesson</option>
                      <option>PDF Document</option>
                      <option>Written Lesson</option>
                      <option>Assignment</option>
                      <option>Quiz</option>
                      <option>Exam</option>
                      <option>Live Class</option>
                    </select>
                  )}
                </label>
                <label className="full-field">
                  Description
                  <textarea placeholder="Add a short description" />
                </label>
                {modal === 'lesson' && (
                  <>
                    <label>
                      Module
                      <select defaultValue={modules[0]?.number}>
                        {modules.map((module) => (
                          <option key={module.id} value={module.number}>
                            Module {module.number} — {module.title}
                          </option>
                        ))}
                      </select>
                    </label>
                    <label>
                      Estimated duration
                      <input placeholder="e.g. 20 minutes" />
                    </label>
                    <label>
                      Status
                      <select defaultValue="Draft">
                        <option>Draft</option>
                        <option>Published</option>
                      </select>
                    </label>
                  </>
                )}
              </div>
              <div className="modal-actions">
                <button className="outline-button" onClick={() => setModal(null)}>
                  Cancel
                </button>
                <button
                  className="button"
                  onClick={() => {
                    if (modal === 'module') setCreatedModule(true)
                    else setCreatedLesson(true)
                    setModal(null)
                  }}
                >
                  {modal === 'module' ? 'Create Module' : 'Create Lesson'}
                </button>
              </div>
            </>
          )}
        </Modal>
      )}
    </>
  )
}
