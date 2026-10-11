'use client'

import { Award, CalendarDays, ChevronDown } from 'lucide-react'
import Link from 'next/link'
import { useState } from 'react'

import { AddProgramCourseModal } from '@/components/admin/programs/add-program-course-modal'
import { ProgramFormModal } from '@/components/admin/programs/program-form-modal'
import { Modal } from '@/components/shared/modal'
import { Notice } from '@/components/shared/notice'
import { StatGrid } from '@/components/shared/stat-grid'
import { StatusBadge } from '@/components/shared/status-badge'
import { getProgramStructure, getShortCourseStructure, getStructureCourseName } from '@/data/programs'
import { resolveInstructorDisplayName } from '@/data/resolve'
import type { AcademicYear, Program } from '@/types'

export function AdminProgramDetails({ program }: { program: Program }) {
  const shortModules = getShortCourseStructure(program.code)
  const [years, setYears] = useState<AcademicYear[]>(program.type === 'Short Course' ? [] : getProgramStructure(program.code))
  const [expanded, setExpanded] = useState<string[]>(
    program.type === 'Short Course' ? [] : getProgramStructure(program.code).slice(0, 2).map((year) => year.id),
  )
  const [moduleOpen, setModuleOpen] = useState(false)
  const [courseOpen, setCourseOpen] = useState(false)
  const [notice, setNotice] = useState('')
  const [archive, setArchive] = useState(false)
  const toggle = (key: string) =>
    setExpanded((current) => (current.includes(key) ? current.filter((item) => item !== key) : [...current, key]))
  const addYear = () => {
    setYears((current) => {
      const nextNumber = current.length + 1
      return [
        ...current,
        {
          id: `${program.code}-Y${nextNumber}`,
          name: `Year ${nextNumber}`,
          semesters: [
            { id: `${program.code}-Y${nextNumber}-S1`, name: 'Semester 1', courses: [] },
            { id: `${program.code}-Y${nextNumber}-S2`, name: 'Semester 2', courses: [] },
          ],
        },
      ]
    })
    setNotice('Academic year added successfully.')
  }
  return (
    <>
      <section className="dashboard-content program-details-page">
        <Link className="back-course-link" href="/admin/programs">
          ← Back to Programs
        </Link>
        <header className="program-detail-hero">
          <div>
            <div className="eyebrow orange-text">
              {program.type} · {program.code}
            </div>
            <h1>{program.name}</h1>
            <p>
              {program.department} · {program.duration}
            </p>
            <StatusBadge status={program.status} />
          </div>
          <div className="program-detail-actions">
            <button className="outline-button">Edit Program</button>
            <button className="outline-button" onClick={() => setArchive(true)}>
              Archive Program
            </button>
            <Link className="button" href="/admin/students">
              View Students
            </Link>
          </div>
        </header>
        {notice && <Notice>{notice}</Notice>}
        <StatGrid
          className="student-admin-stats program-enrollment-stats"
          items={[
            { label: 'Total Students', value: program.students },
            { label: 'Active Students', value: Math.round(program.students * 0.86) },
            { label: 'Completed Students', value: Math.round(program.students * 0.22) },
            { label: 'Pending Enrollment', value: '12' },
          ]}
        />
        <div className="program-overview-panel admin-panel">
          <div className="eyebrow">Program overview</div>
          <h2>Program Overview</h2>
          <p>
            This {program.type.toLowerCase()} provides structured learning in {program.department}, combining practical lessons,
            assessments, and instructor-led study.
          </p>
        </div>
        {program.type === 'Short Course' ? (
          <section className="structure-panel short-structure-panel">
            <div className="structure-heading">
              <div>
                <div className="eyebrow">Learning structure</div>
                <h2>Program → Modules → Lessons → Assessment → Certificate</h2>
              </div>
              <button className="button" onClick={() => setModuleOpen(true)}>
                + Add Module
              </button>
            </div>
            <div className="structure-flow">
              <span>Program</span>
              <b>→</b>
              <span>Modules</span>
              <b>→</b>
              <span>Lessons</span>
              <b>→</b>
              <span>Assessment</span>
              <b>→</b>
              <span>Certificate</span>
            </div>
            {shortModules.map((module) => (
              <div className="short-module-row" key={module.id}>
                <span className="module-index">{module.name.split(':')[0]}</span>
                <div>
                  <strong>{module.name.split(': ')[1]}</strong>
                  <span>
                    {module.lessons} lessons · {module.status}
                  </span>
                </div>
                <button className="text-link">View Lessons</button>
              </div>
            ))}
            <div className="certificate-row">
              <Award />
              <div>
                <strong>Final Assessment</strong>
                <span>Certificate issued upon successful completion</span>
              </div>
              <span className="student-status active">Certificate</span>
            </div>
            {moduleOpen && (
              <ProgramFormModal
                onClose={() => setModuleOpen(false)}
                onSaved={() => {
                  setModuleOpen(false)
                  setNotice('Module added successfully.')
                }}
              />
            )}
          </section>
        ) : (
          <section className="structure-panel academic-structure-panel">
            <div className="structure-heading">
              <div>
                <div className="eyebrow">Academic structure</div>
                <h2>Program → Academic Year → Semester → Courses → Lessons</h2>
              </div>
            </div>
            {years.length ? (
              years.map((year) => (
                <div className="academic-year-block" key={year.id}>
                  <button className="academic-year-heading" onClick={() => toggle(year.id)} aria-expanded={expanded.includes(year.id)}>
                    <span>
                      <ChevronDown className={expanded.includes(year.id) ? 'rotate-chevron' : ''} />
                      <strong>{year.name}</strong>
                    </span>
                    <small>
                      {year.semesters.length} semesters · {year.semesters.reduce((sum, semester) => sum + semester.courses.length, 0)}{' '}
                      courses
                    </small>
                  </button>
                  {expanded.includes(year.id) && (
                    <div className="semester-list">
                      {year.semesters.map((semester) => (
                        <div className="semester-block" key={semester.id}>
                          <div className="semester-heading">
                            <div>
                              <strong>{semester.name}</strong>
                              <span>
                                {semester.courses.length} courses · {semester.courses.length * 32} students · Active
                              </span>
                            </div>
                            <div>
                              <button className="text-link">View</button>
                              <button className="text-link">Edit</button>
                              <button className="text-link" onClick={() => setCourseOpen(true)}>
                                + Add Course
                              </button>
                            </div>
                          </div>
                          {semester.courses.length ? (
                            semester.courses.map((course) => (
                              <div className="structure-course-row" key={course.courseCode}>
                                <span className="course-code-badge">{course.courseCode}</span>
                                <div>
                                  <strong>{getStructureCourseName(course.courseCode)}</strong>
                                  <span>
                                    {resolveInstructorDisplayName(course.instructorId)} · {course.credits} credits · Lessons
                                  </span>
                                </div>
                                <span className="student-status active">Active</span>
                              </div>
                            ))
                          ) : (
                            <div className="structure-empty">
                              <p>No courses assigned</p>
                              <button className="text-link" onClick={() => setCourseOpen(true)}>
                                + Add Course
                              </button>
                            </div>
                          )}
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              ))
            ) : (
              <div className="managed-student-empty compact">
                <CalendarDays />
                <h2>No academic years yet</h2>
                <p>Add an academic year to begin structuring this program.</p>
                <button className="button" onClick={addYear}>
                  + Add Academic Year
                </button>
              </div>
            )}
            <button className="outline-button add-year-button" onClick={addYear}>
              + Add Academic Year
            </button>
            {courseOpen && (
              <AddProgramCourseModal
                onClose={() => setCourseOpen(false)}
                onSaved={() => {
                  setCourseOpen(false)
                  setNotice('Course assigned successfully.')
                }}
              />
            )}
          </section>
        )}
        {archive && (
          <Modal onClose={() => setArchive(false)}>
            <div className="eyebrow orange-text">Program action</div>
            <h2>Archive this program?</h2>
            <p className="modal-muted">This will move {program.name} to the archived programs list. This is a prototype interaction.</p>
            <div className="modal-actions">
              <button className="outline-button" onClick={() => setArchive(false)}>
                Cancel
              </button>
              <button
                className="button"
                onClick={() => {
                  setArchive(false)
                  setNotice('Program archived successfully.')
                }}
              >
                Archive Program
              </button>
            </div>
          </Modal>
        )}
      </section>
    </>
  )
}
