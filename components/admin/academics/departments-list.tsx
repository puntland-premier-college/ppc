'use client'

import { Network } from 'lucide-react'
import { useMemo, useState } from 'react'

import { AcademicsSubNav } from '@/components/admin/academics/academics-subnav'
import { DepartmentFormModal } from '@/components/admin/academics/department-form-modal'
import { Notice } from '@/components/shared/notice'
import { PageHeader } from '@/components/shared/page-header'
import { SearchInput } from '@/components/shared/search-input'
import { StatGrid } from '@/components/shared/stat-grid'
import { StatusBadge } from '@/components/shared/status-badge'
import type {
  AdminDepartment,
  DepartmentFacultyOption,
} from '@/lib/admin/departments'

export function AdminDepartments({
  departments,
  faculties,
  loadError,
}: {
  departments: AdminDepartment[]
  faculties: DepartmentFacultyOption[]
  loadError?: string | null
}) {
  const [query, setQuery] = useState('')
  const [faculty, setFaculty] = useState('All')
  const [status, setStatus] = useState('All')
  const [modal, setModal] = useState<{ department?: AdminDepartment } | null>(null)
  const [notice, setNotice] = useState<{ text: string; tone: 'success' | 'error' } | null>(null)

  const filtered = useMemo(
    () =>
      departments.filter((item) => {
        if (status !== 'All' && item.status !== status) return false
        if (faculty !== 'All' && item.facultyId !== faculty) return false
        return `${item.name} ${item.code} ${item.facultyName} ${item.facultyCode}`
          .toLowerCase()
          .includes(query.toLowerCase())
      }),
    [departments, query, faculty, status],
  )

  const stats = useMemo(
    () => [
      { label: 'Total Departments', value: String(departments.length) },
      {
        label: 'Active',
        value: String(departments.filter((item) => item.status === 'Active').length),
      },
      { label: 'Faculties', value: String(faculties.length) },
    ],
    [departments, faculties],
  )

  return (
    <>
      <section className="dashboard-content programs-management-page">
        <PageHeader
          className="admin-page-header"
          eyebrow="Academic administration"
          title="Departments"
          description="Departments belong to one faculty. Programs can be assigned to a department."
        >
          <button
            className="button"
            type="button"
            onClick={() => {
              setModal({})
              setNotice(null)
            }}
          >
            + Create Department
          </button>
        </PageHeader>
        <AcademicsSubNav />
        {loadError ? <Notice tone="error">{loadError}</Notice> : null}
        {notice ? <Notice tone={notice.tone}>{notice.text}</Notice> : null}
        <StatGrid className="student-admin-stats program-stats" items={stats} />
        <div className="admin-student-filters">
          <SearchInput
            value={query}
            onChange={setQuery}
            placeholder="Search department, code, or faculty"
            label="Search departments"
          />
          <select
            value={faculty}
            onChange={(event) => setFaculty(event.target.value)}
            aria-label="Filter by faculty"
          >
            <option value="All">All Faculties</option>
            {faculties.map((item) => (
              <option key={item.id} value={item.id}>
                {item.code} — {item.name}
              </option>
            ))}
          </select>
          <select value={status} onChange={(event) => setStatus(event.target.value)} aria-label="Filter by status">
            <option>All</option>
            <option>Active</option>
            <option>Inactive</option>
          </select>
          <button
            className="outline-button"
            type="button"
            onClick={() => {
              setQuery('')
              setFaculty('All')
              setStatus('All')
            }}
          >
            Clear Filters
          </button>
        </div>
        {!loadError && filtered.length ? (
          <div className="managed-student-table-wrap">
            <table className="managed-student-table">
              <caption className="sr-only">Departments</caption>
              <thead>
                <tr>
                  <th>Department</th>
                  <th>Code</th>
                  <th>Faculty</th>
                  <th>Programs</th>
                  <th>Status</th>
                  <th>Actions</th>
                </tr>
              </thead>
              <tbody>
                {filtered.map((item) => (
                  <tr key={item.id}>
                    <td>
                      <strong>{item.name}</strong>
                    </td>
                    <td>{item.code}</td>
                    <td>
                      {item.facultyCode ? `${item.facultyCode} — ${item.facultyName}` : '—'}
                    </td>
                    <td>{item.programCount}</td>
                    <td>
                      <StatusBadge status={item.status} />
                    </td>
                    <td>
                      <button
                        className="text-link"
                        type="button"
                        onClick={() => {
                          setModal({ department: item })
                          setNotice(null)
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
        ) : null}
        {!loadError && !filtered.length ? (
          <div className="empty-state">
            <Network />
            <h3>No departments found</h3>
            <p>Create a faculty first, then add departments under it.</p>
          </div>
        ) : null}
      </section>
      {modal ? (
        <DepartmentFormModal
          department={modal.department}
          faculties={faculties}
          onClose={() => setModal(null)}
          onSaved={(message) => {
            setModal(null)
            setNotice({ tone: 'success', text: message })
          }}
        />
      ) : null}
    </>
  )
}
