'use client'

import { Building2 } from 'lucide-react'
import Link from 'next/link'
import { useMemo, useState } from 'react'

import { AcademicsSubNav } from '@/components/admin/academics/academics-subnav'
import { FacultyFormModal } from '@/components/admin/academics/faculty-form-modal'
import { Notice } from '@/components/shared/notice'
import { PageHeader } from '@/components/shared/page-header'
import { SearchInput } from '@/components/shared/search-input'
import { StatGrid } from '@/components/shared/stat-grid'
import { StatusBadge } from '@/components/shared/status-badge'
import type { AdminFaculty } from '@/lib/admin/faculties'

export function AdminFaculties({
  faculties,
  loadError,
}: {
  faculties: AdminFaculty[]
  loadError?: string | null
}) {
  const [query, setQuery] = useState('')
  const [status, setStatus] = useState('All')
  const [modal, setModal] = useState<{ faculty?: AdminFaculty } | null>(null)
  const [notice, setNotice] = useState<{ text: string; tone: 'success' | 'error' } | null>(null)

  const filtered = useMemo(
    () =>
      faculties.filter(
        (item) =>
          (status === 'All' || item.status === status) &&
          `${item.name} ${item.code}`.toLowerCase().includes(query.toLowerCase()),
      ),
    [faculties, query, status],
  )

  const stats = useMemo(
    () => [
      { label: 'Total Faculties', value: String(faculties.length) },
      {
        label: 'Active',
        value: String(faculties.filter((item) => item.status === 'Active').length),
      },
      {
        label: 'Inactive',
        value: String(faculties.filter((item) => item.status === 'Inactive').length),
      },
    ],
    [faculties],
  )

  return (
    <>
      <section className="dashboard-content programs-management-page">
        <PageHeader
          className="admin-page-header"
          eyebrow="Academic administration"
          title="Faculties"
          description="Organize PPC academic units. Departments and programs hang under faculties."
        >
          <button
            className="button"
            type="button"
            onClick={() => {
              setModal({})
              setNotice(null)
            }}
          >
            + Create Faculty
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
            placeholder="Search faculty name or code"
            label="Search faculties"
          />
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
              setStatus('All')
            }}
          >
            Clear Filters
          </button>
        </div>
        {!loadError && filtered.length ? (
          <div className="managed-student-table-wrap">
            <table className="managed-student-table">
              <caption className="sr-only">Faculties</caption>
              <thead>
                <tr>
                  <th>Faculty</th>
                  <th>Code</th>
                  <th>Departments</th>
                  <th>Status</th>
                  <th>Actions</th>
                </tr>
              </thead>
              <tbody>
                {filtered.map((item) => (
                  <tr key={item.id}>
                    <td>
                      <strong>{item.name}</strong>
                      {item.description ? <small className="enrollment-id">{item.description}</small> : null}
                    </td>
                    <td>{item.code}</td>
                    <td>{item.departmentCount}</td>
                    <td>
                      <StatusBadge status={item.status} />
                    </td>
                    <td>
                      <Link className="text-link" href={`/admin/academics/faculties/${item.id}`}>
                        View
                      </Link>
                      <button
                        className="text-link"
                        type="button"
                        onClick={() => {
                          setModal({ faculty: item })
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
            <Building2 />
            <h3>No faculties found</h3>
            <p>Create a faculty before adding departments.</p>
          </div>
        ) : null}
      </section>
      {modal ? (
        <FacultyFormModal
          faculty={modal.faculty}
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
