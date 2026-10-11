'use client'

import { UserRound } from 'lucide-react'
import Link from 'next/link'
import { useState } from 'react'

import { InstructorFormModal } from '@/components/admin/instructors/instructor-form-modal'
import { Notice } from '@/components/shared/notice'
import { PageHeader } from '@/components/shared/page-header'
import { SearchInput } from '@/components/shared/search-input'
import { StatGrid } from '@/components/shared/stat-grid'
import { StatusBadge } from '@/components/shared/status-badge'
import { instructors } from '@/data/instructors'
import { getInitials } from '@/lib/format'
import type { Instructor } from '@/types'

export function AdminInstructors() {
  const [query, setQuery] = useState('')
  const [department, setDepartment] = useState('All Departments')
  const [status, setStatus] = useState('All')
  const [teaching, setTeaching] = useState('All')
  const [modal, setModal] = useState<{ instructor?: Instructor } | null>(null)
  const [notice, setNotice] = useState('')
  const filtered = instructors.filter(
    (item) =>
      (department === 'All Departments' || item.department === department) &&
      (status === 'All' || item.status === status) &&
      (teaching === 'All' || (teaching === 'Has Courses' ? item.courses > 0 : item.courses === 0)) &&
      `${item.name} ${item.id} ${item.email}`.toLowerCase().includes(query.toLowerCase()),
  )
  const clear = () => {
    setQuery('')
    setDepartment('All Departments')
    setStatus('All')
    setTeaching('All')
  }
  return (
    <>
      <section className="dashboard-content admin-instructors-page">
        <PageHeader
          className="admin-page-header"
          eyebrow="Faculty administration"
          title="Instructors"
          description="Manage instructors, teaching assignments, and instructor status."
        >
          <button
            className="button"
            onClick={() => {
              setModal({})
              setNotice('')
            }}
          >
            + Add Instructor
          </button>
        </PageHeader>
        {notice && <Notice>{notice}</Notice>}
        <StatGrid
          className="student-admin-stats"
          items={[
            { label: 'Total Instructors', value: '86' },
            { label: 'Active Instructors', value: '72' },
            { label: 'Pending Instructors', value: '9' },
            { label: 'With Assigned Courses', value: '68' },
          ]}
        />
        <div className="admin-student-filters">
          <SearchInput value={query} onChange={setQuery} placeholder="Search name, ID, or email" label="Search instructors" />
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
            <option>Pending</option>
            <option>Suspended</option>
          </select>
          <select value={teaching} onChange={(event) => setTeaching(event.target.value)} aria-label="Filter by teaching">
            <option>All</option>
            <option>Has Courses</option>
            <option>No Courses</option>
          </select>
          <button className="outline-button" onClick={clear}>
            Clear Filters
          </button>
        </div>
        {filtered.length ? (
          <>
            <div className="managed-student-table-wrap">
              <table className="managed-student-table instructor-table">
                <caption className="sr-only">Instructor management list</caption>
                <thead>
                  <tr>
                    <th>Instructor</th>
                    <th>Instructor ID</th>
                    <th>Email</th>
                    <th>Department</th>
                    <th>Courses</th>
                    <th>Students</th>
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
                      <td>{item.department}</td>
                      <td>{item.courses} Courses</td>
                      <td>{item.students} Students</td>
                      <td>
                        <StatusBadge status={item.status} />
                      </td>
                      <td>
                        <Link className="text-link" href={`/admin/instructors/${item.id}`}>
                          View
                        </Link>
                        <button
                          className="text-link"
                          onClick={() => {
                            setModal({ instructor: item })
                            setNotice('')
                          }}
                        >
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
                  <p>
                    {item.department} · {item.courses} Courses · {item.students} Students
                  </p>
                  <div>
                    <Link className="text-link" href={`/admin/instructors/${item.id}`}>
                      View
                    </Link>
                    <button
                      className="text-link"
                      onClick={() => {
                        setModal({ instructor: item })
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
            <UserRound />
            <h2>No instructors match your filters.</h2>
            <p>Instructors added to PPC will appear here.</p>
            <button className="button" onClick={clear}>
              Clear Filters
            </button>
          </div>
        )}
        {modal && (
          <InstructorFormModal
            instructor={modal.instructor}
            onClose={() => setModal(null)}
            onSaved={() => {
              setModal(null)
              setNotice(modal.instructor ? 'Instructor updated successfully.' : 'Instructor added successfully.')
            }}
          />
        )}
      </section>
    </>
  )
}
