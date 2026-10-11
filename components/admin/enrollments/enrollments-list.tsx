'use client'

import { ClipboardCheck } from 'lucide-react'
import Link from 'next/link'
import { useState } from 'react'

import { EnrollmentFormModal } from '@/components/admin/enrollments/enrollment-form-modal'
import { Notice } from '@/components/shared/notice'
import { PageHeader } from '@/components/shared/page-header'
import { SearchInput } from '@/components/shared/search-input'
import { StatGrid } from '@/components/shared/stat-grid'
import { StatusBadge } from '@/components/shared/status-badge'
import { enrollments } from '@/data/enrollments'
import {
  resolveEnrollmentStudent,
  resolveProgramName,
  resolveSemesterName,
  resolveYearName,
} from '@/data/resolve'
import { getInitials } from '@/lib/format'

export function AdminEnrollments() {
  const [query, setQuery] = useState('')
  const [tab, setTab] = useState('All')
  const [program, setProgram] = useState('All Programs')
  const [year, setYear] = useState('All Years')
  const [semester, setSemester] = useState('All Semesters')
  const [status, setStatus] = useState('All')
  const [modal, setModal] = useState(false)
  const [notice, setNotice] = useState('')
  const rows = enrollments.map((item) => {
    const student = resolveEnrollmentStudent(item)
    return {
      ...item,
      studentName: student?.name ?? item.studentId,
      email: student?.email ?? '',
      programName: resolveProgramName(item.programId),
      yearName: resolveYearName(item.academicYearId),
      semesterName: resolveSemesterName(item.semesterId),
    }
  })
  const filtered = rows.filter(
    (item) =>
      (tab === 'All' || (tab === 'Applications' ? item.status === 'Pending' : item.status === tab)) &&
      (status === 'All' || item.status === status) &&
      (program === 'All Programs' ||
        (program === 'Bachelor'
          ? item.type === 'Bachelor'
          : program === 'Diploma'
            ? item.type === 'Diploma'
            : item.type === 'Short Course')) &&
      (year === 'All Years' || item.yearName === year || (year === 'Short Course' && !item.academicYearId)) &&
      (semester === 'All Semesters' || item.semesterName === semester || (semester === 'Modules' && !item.semesterId)) &&
      `${item.studentName} ${item.studentId} ${item.id} ${item.email}`.toLowerCase().includes(query.toLowerCase()),
  )
  const clear = () => {
    setQuery('')
    setTab('All')
    setProgram('All Programs')
    setYear('All Years')
    setSemester('All Semesters')
    setStatus('All')
  }
  return (
    <>
      <section className="dashboard-content enrollment-page">
        <PageHeader
          className="admin-page-header"
          eyebrow="Academic administration"
          title="Enrollment"
          description="Manage student applications, admissions, and program enrollment."
        >
          <button
            className="button"
            onClick={() => {
              setModal(true)
              setNotice('')
            }}
          >
            + New Enrollment
          </button>
        </PageHeader>
        {notice && <Notice>{notice}</Notice>}
        <StatGrid
          className="student-admin-stats enrollment-stats"
          items={[
            { label: 'Total Enrollments', value: '1,248' },
            { label: 'Active Enrollments', value: '1,106' },
            { label: 'Pending Applications', value: '24' },
            { label: 'Completed Enrollments', value: '142' },
          ]}
        />
        <div className="enrollment-tabs">
          {['All', 'Applications', 'Pending', 'Active', 'Completed', 'Rejected'].map((item) => (
            <button key={item} className={tab === item ? 'active' : ''} onClick={() => setTab(item)}>
              {item}
            </button>
          ))}
        </div>
        <div className="admin-student-filters enrollment-filters">
          <SearchInput
            value={query}
            onChange={setQuery}
            placeholder="Search student, ID, enrollment ID, or email"
            label="Search enrollments"
          />
          <select value={program} onChange={(event) => setProgram(event.target.value)} aria-label="Filter by program">
            <option>All Programs</option>
            <option>Bachelor</option>
            <option>Diploma</option>
            <option>Short Course</option>
          </select>
          <select value={year} onChange={(event) => setYear(event.target.value)} aria-label="Filter by academic year">
            <option>All Years</option>
            <option>Year 1</option>
            <option>Year 2</option>
            <option>Year 3</option>
            <option>Year 4</option>
          </select>
          <select value={semester} onChange={(event) => setSemester(event.target.value)} aria-label="Filter by semester">
            <option>All Semesters</option>
            <option>Semester 1</option>
            <option>Semester 2</option>
          </select>
          <select value={status} onChange={(event) => setStatus(event.target.value)} aria-label="Filter by status">
            <option>All</option>
            <option>Pending</option>
            <option>Active</option>
            <option>Completed</option>
            <option>Rejected</option>
          </select>
          <button className="outline-button" onClick={clear}>
            Clear Filters
          </button>
        </div>
        {filtered.length ? (
          <>
            <div className="managed-student-table-wrap">
              <table className="managed-student-table enrollment-table">
                <caption className="sr-only">Enrollment management list</caption>
                <thead>
                  <tr>
                    <th>Student</th>
                    <th>Student ID</th>
                    <th>Program</th>
                    <th>Academic Year</th>
                    <th>Semester</th>
                    <th>Enrollment Date</th>
                    <th>Status</th>
                    <th>Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {filtered.map((item) => (
                    <tr key={item.id}>
                      <td>
                        <span className="admin-student-name">
                          <span className="student-avatar">{getInitials(item.studentName)}</span>
                          <strong>{item.studentName}</strong>
                        </span>
                        <small className="enrollment-id">{item.id}</small>
                      </td>
                      <td>{item.studentId}</td>
                      <td>{item.programName}</td>
                      <td>{item.academicYearId ? item.yearName : 'Short Course'}</td>
                      <td>{item.semesterId ? item.semesterName : 'Modules'}</td>
                      <td>{item.date}</td>
                      <td>
                        <StatusBadge status={item.status} />
                      </td>
                      <td>
                        <Link className="text-link" href={`/admin/enrollments/${item.id}`}>
                          View
                        </Link>
                        <button className="text-link">Edit</button>
                        <button className="icon-button table-more" aria-label={`More actions for ${item.studentName}`}>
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
                <article key={item.id}>
                  <div className="program-card-heading">
                    <div>
                      <strong>{item.studentName}</strong>
                      <small>
                        {item.studentId} · {item.id}
                      </small>
                    </div>
                    <StatusBadge status={item.status} />
                  </div>
                  <p>{item.programName}</p>
                  <small>
                    {item.academicYearId ? item.yearName : 'Short Course'} · {item.semesterId ? item.semesterName : 'Modules'} · {item.date}
                  </small>
                  <div>
                    <Link className="text-link" href={`/admin/enrollments/${item.id}`}>
                      View
                    </Link>
                    <button className="text-link">Edit</button>
                  </div>
                </article>
              ))}
            </div>
          </>
        ) : (
          <div className="managed-student-empty">
            <ClipboardCheck />
            <h2>No enrollments match your filters.</h2>
            <p>Create an enrollment to connect a student with a program.</p>
            <button className="button" onClick={clear}>
              Clear Filters
            </button>
          </div>
        )}
        {modal && (
          <EnrollmentFormModal
            onClose={() => setModal(false)}
            onSaved={() => {
              setModal(false)
              setNotice('Enrollment created successfully.')
            }}
          />
        )}
      </section>
    </>
  )
}
