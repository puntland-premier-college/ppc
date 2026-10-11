'use client'

import { BookOpen } from 'lucide-react'
import Link from 'next/link'
import { useState } from 'react'

import { CourseFormModal } from '@/components/admin/courses/course-form-modal'
import { Notice } from '@/components/shared/notice'
import { PageHeader } from '@/components/shared/page-header'
import { SearchInput } from '@/components/shared/search-input'
import { StatGrid } from '@/components/shared/stat-grid'
import { StatusBadge } from '@/components/shared/status-badge'
import { courses } from '@/data/courses'
import { getProgram } from '@/data/programs'
import { resolveInstructorName, resolveProgramName } from '@/data/resolve'
import type { Course } from '@/types'

export function AdminCourses() {
  const [query, setQuery] = useState('')
  const [program, setProgram] = useState('All Programs')
  const [department, setDepartment] = useState('All Departments')
  const [status, setStatus] = useState('All')
  const [modal, setModal] = useState<{ course?: Course } | null>(null)
  const [notice, setNotice] = useState('')
  const filtered = courses.filter(
    (item) =>
      (program === 'All Programs' ||
        (program === 'Bachelor programs'
          ? getProgram(item.programId)?.type === 'Bachelor Degree'
          : program === 'Diploma programs'
            ? getProgram(item.programId)?.type === 'Diploma'
            : getProgram(item.programId)?.type === 'Short Course')) &&
      (department === 'All Departments' || item.department === department) &&
      (status === 'All' || item.status === status) &&
      `${item.name} ${item.code}`.toLowerCase().includes(query.toLowerCase()),
  )
  const clear = () => {
    setQuery('')
    setProgram('All Programs')
    setDepartment('All Departments')
    setStatus('All')
  }
  return (
    <>
      <section className="dashboard-content courses-management-page">
        <PageHeader
          className="admin-page-header"
          eyebrow="Course administration"
          title="Courses"
          description="Create and manage courses across PPC academic programs."
        >
          <button
            className="button"
            onClick={() => {
              setModal({})
              setNotice('')
            }}
          >
            + Create Course
          </button>
        </PageHeader>
        {notice && <Notice>{notice}</Notice>}
        <StatGrid
          className="student-admin-stats course-stats"
          items={[
            { label: 'Total Courses', value: '74' },
            { label: 'Active Courses', value: '68' },
            { label: 'Draft Courses', value: '5' },
            { label: 'Archived Courses', value: '1' },
          ]}
        />
        <div className="admin-student-filters">
          <SearchInput value={query} onChange={setQuery} placeholder="Search course name or code" label="Search courses" />
          <select value={program} onChange={(event) => setProgram(event.target.value)} aria-label="Filter by program">
            <option>All Programs</option>
            <option>Bachelor programs</option>
            <option>Diploma programs</option>
            <option>Short Courses</option>
          </select>
          <select value={department} onChange={(event) => setDepartment(event.target.value)} aria-label="Filter by department">
            <option>All Departments</option>
            <option>Computer Science</option>
            <option>Business</option>
            <option>Accounting</option>
            <option>Languages</option>
          </select>
          <select value={status} onChange={(event) => setStatus(event.target.value)} aria-label="Filter by status">
            <option>All</option>
            <option>Active</option>
            <option>Draft</option>
            <option>Archived</option>
          </select>
          <button className="outline-button" onClick={clear}>
            Clear Filters
          </button>
        </div>
        {filtered.length ? (
          <>
            <div className="managed-student-table-wrap">
              <table className="managed-student-table courses-table">
                <caption className="sr-only">Course management list</caption>
                <thead>
                  <tr>
                    <th>Course</th>
                    <th>Course Code</th>
                    <th>Program</th>
                    <th>Semester</th>
                    <th>Instructor</th>
                    <th>Students</th>
                    <th>Lessons</th>
                    <th>Status</th>
                    <th>Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {filtered.map((item) => (
                    <tr key={item.code}>
                      <td>
                        <strong className="program-name-cell">{item.name}</strong>
                      </td>
                      <td>{item.code}</td>
                      <td>{resolveProgramName(item.programId)}</td>
                      <td>{item.placement}</td>
                      <td>{resolveInstructorName(item.instructorId)}</td>
                      <td>{item.students} Students</td>
                      <td>{item.lessons} Lessons</td>
                      <td>
                        <StatusBadge status={item.status} />
                      </td>
                      <td>
                        <Link className="text-link" href={`/admin/courses/${item.code}`}>
                          View
                        </Link>
                        <button className="text-link" onClick={() => setModal({ course: item })}>
                          Edit
                        </button>
                        <button className="icon-button table-more" aria-label={`More actions for ${item.name}`}>
                          •••
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <div className="managed-student-cards">
              {filtered.map((item) => (
                <article key={item.code}>
                  <div className="program-card-heading">
                    <div>
                      <strong>{item.name}</strong>
                      <small>
                        {item.code} · {resolveProgramName(item.programId)}
                      </small>
                    </div>
                    <StatusBadge status={item.status} />
                  </div>
                  <p>
                    {item.placement} · {resolveInstructorName(item.instructorId)}
                  </p>
                  <small>
                    {item.students} students · {item.lessons} lessons
                  </small>
                  <div>
                    <Link className="text-link" href={`/admin/courses/${item.code}`}>
                      View
                    </Link>
                    <button className="text-link" onClick={() => setModal({ course: item })}>
                      Edit
                    </button>
                  </div>
                </article>
              ))}
            </div>
          </>
        ) : (
          <div className="managed-student-empty">
            <BookOpen />
            <h2>No courses yet</h2>
            <p>Create your first course to begin building the PPC learning catalog.</p>
            <button className="button" onClick={() => setModal({})}>
              + Create Course
            </button>
          </div>
        )}
        {modal && (
          <CourseFormModal
            course={modal.course}
            onClose={() => setModal(null)}
            onSaved={() => {
              setModal(null)
              setNotice(modal.course ? 'Course updated successfully.' : 'Course created successfully.')
            }}
          />
        )}
      </section>
    </>
  )
}
