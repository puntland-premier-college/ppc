'use client'

import { GraduationCap } from 'lucide-react'
import Link from 'next/link'
import { useState } from 'react'

import { ProgramFormModal } from '@/components/admin/programs/program-form-modal'
import { Notice } from '@/components/shared/notice'
import { PageHeader } from '@/components/shared/page-header'
import { SearchInput } from '@/components/shared/search-input'
import { StatGrid } from '@/components/shared/stat-grid'
import { StatusBadge } from '@/components/shared/status-badge'
import { programs } from '@/data/programs'

export function AdminPrograms() {
  const [query, setQuery] = useState('')
  const [type, setType] = useState('All')
  const [status, setStatus] = useState('All')
  const [modal, setModal] = useState(false)
  const [notice, setNotice] = useState('')
  const filtered = programs.filter(
    (item) =>
      (type === 'All' || item.type === type) &&
      (status === 'All' || item.status === status) &&
      `${item.name} ${item.code}`.toLowerCase().includes(query.toLowerCase()),
  )
  const clear = () => {
    setQuery('')
    setType('All')
    setStatus('All')
  }
  return (
    <>
      <section className="dashboard-content programs-management-page">
        <PageHeader
          className="admin-page-header"
          eyebrow="Academic administration"
          title="Programs"
          description="Create and manage academic programs and their learning structure."
        >
          <button
            className="button"
            onClick={() => {
              setModal(true)
              setNotice('')
            }}
          >
            + Create Program
          </button>
        </PageHeader>
        {notice && <Notice>{notice}</Notice>}
        <StatGrid
          className="student-admin-stats program-stats"
          items={[
            { label: 'Total Programs', value: '12' },
            { label: 'Bachelor Programs', value: '5' },
            { label: 'Diploma Programs', value: '4' },
            { label: 'Short Courses', value: '3' },
          ]}
        />
        <div className="admin-student-filters">
          <SearchInput value={query} onChange={setQuery} placeholder="Search program name or code" label="Search programs" />
          <select value={type} onChange={(event) => setType(event.target.value)} aria-label="Filter by program type">
            <option>All</option>
            <option>Bachelor Degree</option>
            <option>Diploma</option>
            <option>Short Course</option>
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
              <table className="managed-student-table programs-table">
                <caption className="sr-only">Program management list</caption>
                <thead>
                  <tr>
                    <th>Program</th>
                    <th>Code</th>
                    <th>Type</th>
                    <th>Department</th>
                    <th>Duration</th>
                    <th>Students</th>
                    <th>Courses / Modules</th>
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
                      <td>{item.type}</td>
                      <td>{item.department}</td>
                      <td>{item.duration}</td>
                      <td>{item.students}</td>
                      <td>{item.units}</td>
                      <td>
                        <StatusBadge status={item.status} />
                      </td>
                      <td>
                        <Link className="text-link" href={`/admin/programs/${item.code}`}>
                          View
                        </Link>
                        <button className="text-link">Edit</button>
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
                        {item.code} · {item.type}
                      </small>
                    </div>
                    <StatusBadge status={item.status} />
                  </div>
                  <p>
                    {item.department} · {item.duration}
                  </p>
                  <small>
                    {item.students} students · {item.units} courses/modules
                  </small>
                  <div>
                    <Link className="text-link" href={`/admin/programs/${item.code}`}>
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
            <GraduationCap />
            <h2>No programs yet</h2>
            <p>Create your first academic program to begin building the PPG learning structure.</p>
            <button className="button" onClick={() => setModal(true)}>
              + Create Program
            </button>
          </div>
        )}
        {modal && (
          <ProgramFormModal
            onClose={() => setModal(false)}
            onSaved={() => {
              setModal(false)
              setNotice('Program created successfully.')
            }}
          />
        )}
      </section>
    </>
  )
}
