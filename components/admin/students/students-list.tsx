'use client'

import { Users } from 'lucide-react'
import Link from 'next/link'
import { useState } from 'react'

import { StudentFormModal } from '@/components/admin/students/student-form-modal'
import { Notice } from '@/components/shared/notice'
import { PageHeader } from '@/components/shared/page-header'
import { SearchInput } from '@/components/shared/search-input'
import { StatGrid } from '@/components/shared/stat-grid'
import { StatusBadge } from '@/components/shared/status-badge'
import { resolveProgramName } from '@/data/resolve'
import { students } from '@/data/students'
import { getInitials } from '@/lib/format'
import type { Student } from '@/types'

export function AdminStudents() {
  const [query, setQuery] = useState('')
  const [program, setProgram] = useState('All Programs')
  const [status, setStatus] = useState('All')
  const [enrollment, setEnrollment] = useState('All')
  const [modal, setModal] = useState<{ student?: Student } | null>(null)
  const [notice, setNotice] = useState('')
  const filtered = students.filter(
    (item) =>
      (program === 'All Programs' ||
        (program === 'Bachelor programs'
          ? item.type === 'Bachelor'
          : program === 'Diploma programs'
            ? item.type === 'Diploma'
            : item.type === 'Short Course')) &&
      (status === 'All' || item.status === status) &&
      (enrollment === 'All' || item.enrollment === enrollment) &&
      `${item.name} ${item.id} ${item.email}`.toLowerCase().includes(query.toLowerCase()),
  )
  const clear = () => {
    setQuery('')
    setProgram('All Programs')
    setStatus('All')
    setEnrollment('All')
  }
  return (
    <>
      <section className="dashboard-content admin-students-page">
        <PageHeader
          className="admin-page-header"
          eyebrow="Student administration"
          title="Students"
          description="Manage students, view enrollment information, and monitor student status."
        >
          <button
            className="button"
            onClick={() => {
              setModal({})
              setNotice('')
            }}
          >
            + Add Student
          </button>
        </PageHeader>
        {notice && <Notice>{notice}</Notice>}
        <StatGrid
          className="student-admin-stats"
          items={[
            { label: 'Total Students', value: '1,248' },
            { label: 'Active Students', value: '1,106' },
            { label: 'Pending Students', value: '24' },
            { label: 'Completed Programs', value: '142' },
          ]}
        />
        <div className="admin-student-filters">
          <SearchInput value={query} onChange={setQuery} placeholder="Search name, ID, or email" label="Search students" />
          <select value={program} onChange={(event) => setProgram(event.target.value)} aria-label="Filter by program">
            <option>All Programs</option>
            <option>Bachelor programs</option>
            <option>Diploma programs</option>
            <option>Short Courses</option>
          </select>
          <select value={status} onChange={(event) => setStatus(event.target.value)} aria-label="Filter by status">
            <option>All</option>
            <option>Active</option>
            <option>Pending</option>
            <option>Suspended</option>
            <option>Completed</option>
          </select>
          <select value={enrollment} onChange={(event) => setEnrollment(event.target.value)} aria-label="Filter by enrollment">
            <option>All</option>
            <option>Enrolled</option>
            <option>Not Enrolled</option>
          </select>
          <button className="outline-button" onClick={clear}>
            Clear Filters
          </button>
        </div>
        {filtered.length ? (
          <>
            <div className="managed-student-table-wrap">
              <table className="managed-student-table">
                <caption className="sr-only">Student management list</caption>
                <thead>
                  <tr>
                    <th>Student</th>
                    <th>Student ID</th>
                    <th>Email</th>
                    <th>Program</th>
                    <th>Enrollment</th>
                    <th>Registration Date</th>
                    <th>Status</th>
                    <th>Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {filtered.map((item) => (
                    <tr key={item.id}>
                      <td>
                        <span className="admin-student-name">
                          <span className="student-avatar">{getInitials(item.name)}</span>
                          <strong>{item.name}</strong>
                        </span>
                      </td>
                      <td>{item.id}</td>
                      <td>{item.email}</td>
                      <td>{resolveProgramName(item.programId)}</td>
                      <td>{item.enrollment}</td>
                      <td>{item.date}</td>
                      <td>
                        <StatusBadge status={item.status} />
                      </td>
                      <td>
                        <Link className="text-link" href={`/admin/students/${item.id}`}>
                          View
                        </Link>
                        <button
                          className="text-link"
                          onClick={() => {
                            setModal({ student: item })
                            setNotice('')
                          }}
                        >
                          Edit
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
                  <div className="admin-student-name">
                    <span className="student-avatar">{getInitials(item.name)}</span>
                    <div>
                      <strong>{item.name}</strong>
                      <small>
                        {item.id} · {item.email}
                      </small>
                    </div>
                    <StatusBadge status={item.status} />
                  </div>
                  <p>{resolveProgramName(item.programId)}</p>
                  <small>
                    {item.enrollment} · Registered {item.date}
                  </small>
                  <div>
                    <Link className="text-link" href={`/admin/students/${item.id}`}>
                      View
                    </Link>
                    <button
                      className="text-link"
                      onClick={() => {
                        setModal({ student: item })
                        setNotice('')
                      }}
                    >
                      Edit
                    </button>
                  </div>
                </article>
              ))}
            </div>
          </>
        ) : (
          <div className="managed-student-empty">
            <Users />
            <h2>No students match your filters.</h2>
            <p>Students registered on PPC will appear here.</p>
            <button className="button" onClick={clear}>
              Clear Filters
            </button>
          </div>
        )}
        {modal && (
          <StudentFormModal
            student={modal.student}
            onClose={() => setModal(null)}
            onSaved={() => {
              setModal(null)
              setNotice(modal.student ? 'Student updated successfully.' : 'Student added successfully.')
            }}
          />
        )}
      </section>
    </>
  )
}
