'use client'

import { UserRound } from 'lucide-react'
import Link from 'next/link'
import { useMemo, useState } from 'react'

import { InstructorFormModal } from '@/components/admin/instructors/instructor-form-modal'
import { Notice } from '@/components/shared/notice'
import { PageHeader } from '@/components/shared/page-header'
import { SearchInput } from '@/components/shared/search-input'
import { StatGrid } from '@/components/shared/stat-grid'
import { StatusBadge } from '@/components/shared/status-badge'
import { getInitials } from '@/lib/format'
import type { Instructor } from '@/types'

export function AdminInstructors({
  instructors,
  loadError,
}: {
  instructors: Instructor[]
  loadError?: string | null
}) {
  const [query, setQuery] = useState('')
  const [status, setStatus] = useState('All')
  const [modal, setModal] = useState<{ instructor?: Instructor } | null>(null)
  const [notice, setNotice] = useState<{ text: string; tone: 'success' | 'error' } | null>(null)

  const filtered = useMemo(
    () =>
      instructors.filter(
        (item) =>
          (status === 'All' || item.status === status) &&
          `${item.name} ${item.id} ${item.email} ${item.specialization}`
            .toLowerCase()
            .includes(query.toLowerCase()),
      ),
    [instructors, query, status],
  )

  const stats = useMemo(() => {
    const active = instructors.filter((i) => i.status === 'Active').length
    const pending = instructors.filter((i) => i.status === 'Pending').length
    const suspended = instructors.filter((i) => i.status === 'Suspended').length
    return [
      { label: 'Total Instructors', value: String(instructors.length) },
      { label: 'Active Instructors', value: String(active) },
      { label: 'Pending Instructors', value: String(pending) },
      { label: 'Suspended Instructors', value: String(suspended) },
    ]
  }, [instructors])

  const clear = () => {
    setQuery('')
    setStatus('All')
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
              setNotice(null)
            }}
          >
            + Add Instructor
          </button>
        </PageHeader>
        {loadError ? <Notice tone="error">{loadError}</Notice> : null}
        {notice && <Notice tone={notice.tone}>{notice.text}</Notice>}
        <StatGrid className="student-admin-stats" items={stats} />
        <div className="admin-student-filters">
          <SearchInput value={query} onChange={setQuery} placeholder="Search name, ID, or email" label="Search instructors" />
          <select value={status} onChange={(event) => setStatus(event.target.value)} aria-label="Filter by status">
            <option>All</option>
            <option>Active</option>
            <option>Pending</option>
            <option>Suspended</option>
          </select>
          <button className="outline-button" onClick={clear}>
            Clear Filters
          </button>
        </div>
        {!loadError && filtered.length ? (
          <>
            <div className="managed-student-table-wrap">
              <table className="managed-student-table instructor-table">
                <caption className="sr-only">Instructor management list</caption>
                <thead>
                  <tr>
                    <th>Instructor</th>
                    <th>Instructor ID</th>
                    <th>Email</th>
                    <th>Specialization</th>
                    <th>City</th>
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
                      <td>{item.email || '—'}</td>
                      <td>{item.specialization || '—'}</td>
                      <td>{item.city || '—'}</td>
                      <td>
                        <StatusBadge status={item.status} />
                      </td>
                      <td>
                        <Link className="text-link" href={`/admin/instructors/${encodeURIComponent(item.id)}`}>
                          View
                        </Link>
                        <button
                          className="text-link"
                          onClick={() => {
                            setModal({ instructor: item })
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
            <div className="managed-student-cards">
              {filtered.map((item) => (
                <article key={item.id}>
                  <div className="admin-student-name">
                    <span className="student-avatar">{getInitials(item.name)}</span>
                    <div>
                      <strong>{item.name}</strong>
                      <small>
                        {item.id} · {item.email || '—'}
                      </small>
                    </div>
                    <StatusBadge status={item.status} />
                  </div>
                  <p>{item.specialization || 'No specialization on file'}</p>
                  <div>
                    <Link className="text-link" href={`/admin/instructors/${encodeURIComponent(item.id)}`}>
                      View
                    </Link>
                    <button
                      className="text-link"
                      onClick={() => {
                        setModal({ instructor: item })
                        setNotice(null)
                      }}
                    >
                      Edit
                    </button>
                  </div>
                </article>
              ))}
            </div>
          </>
        ) : !loadError ? (
          <div className="managed-student-empty">
            <UserRound />
            <h2>{instructors.length === 0 ? 'No instructors yet.' : 'No instructors match your filters.'}</h2>
            <p>
              {instructors.length === 0
                ? 'Provisioned instructor accounts will appear here.'
                : 'Try clearing filters or adjusting your search.'}
            </p>
            {instructors.length > 0 ? (
              <button className="button" onClick={clear}>
                Clear Filters
              </button>
            ) : null}
          </div>
        ) : null}
        {modal && (
          <InstructorFormModal
            instructor={modal.instructor}
            onClose={() => setModal(null)}
            onSaved={(save) => {
              setModal(null)
              if (save.kind === 'updated') {
                setNotice({ tone: 'success', text: save.result.message })
                return
              }
              setNotice({
                tone: 'success',
                text: `${save.result.message} Refresh the page to see the new record in this list.`,
              })
            }}
          />
        )}
      </section>
    </>
  )
}
