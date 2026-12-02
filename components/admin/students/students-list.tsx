'use client'

import { Users } from 'lucide-react'
import Link from 'next/link'
import { useMemo, useState, type ReactNode } from 'react'

import { StudentFormModal } from '@/components/admin/students/student-form-modal'
import { Notice } from '@/components/shared/notice'
import { PageHeader } from '@/components/shared/page-header'
import { SearchInput } from '@/components/shared/search-input'
import { StatGrid } from '@/components/shared/stat-grid'
import { StatusBadge } from '@/components/shared/status-badge'
import { getInitials } from '@/lib/format'
import type { Student } from '@/types'

export function AdminStudents({
  students,
  loadError,
  draftsPanel,
  deletedNumber,
}: {
  students: Student[]
  loadError?: string | null
  /** Unfinished registration drafts, shown above the student list. */
  draftsPanel?: ReactNode
  /** Set after a permanent delete redirects back here. */
  deletedNumber?: string
}) {
  const [query, setQuery] = useState('')
  const [status, setStatus] = useState('All')
  const [modal, setModal] = useState<{ student?: Student } | null>(null)
  const [notice, setNotice] = useState<{ text: string; tone: "success" | "error" } | null>(
    deletedNumber ? { tone: "success", text: `${deletedNumber} was permanently deleted.` } : null,
  )

  const filtered = useMemo(
    () =>
      students.filter(
        (item) =>
          (status === "All" ? item.status !== "Archived" : item.status === status) &&
          `${item.name} ${item.id} ${item.email}`.toLowerCase().includes(query.toLowerCase()),
      ),
    [students, query, status],
  )

  const archivedCount = students.filter((s) => s.status === "Archived").length

  const stats = useMemo(() => {
    const active = students.filter((s) => s.status === 'Active').length
    const pending = students.filter((s) => s.status === 'Pending').length
    const suspended = students.filter((s) => s.status === 'Suspended').length
    return [
      { label: "Total Students", value: String(students.length - archivedCount), hint: archivedCount ? `+ ${archivedCount} archived` : undefined },
      { label: 'Active Students', value: String(active) },
      { label: 'Pending Students', value: String(pending) },
      { label: 'Suspended Students', value: String(suspended) },
    ]
  }, [students, archivedCount])

  const clear = () => {
    setQuery('')
    setStatus('All')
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
          <Link className="button" href="/admin/students/new">
            Register New Student
          </Link>
        </PageHeader>
        {loadError ? <Notice tone="error">{loadError}</Notice> : null}
        {notice && <Notice tone={notice.tone}>{notice.text}</Notice>}
        {draftsPanel}
        <StatGrid className="student-admin-stats" items={stats} />
        <div className="admin-student-filters">
          <SearchInput value={query} onChange={setQuery} placeholder="Search name, ID, or email" label="Search students" />
          <select value={status} onChange={(event) => setStatus(event.target.value)} aria-label="Filter by status">
            <option>All</option>
            <option>Active</option>
            <option>Pending</option>
            <option>Suspended</option>
            <option value="Archived">Archived ({archivedCount})</option>
          </select>
          <button className="outline-button" onClick={clear}>
            Clear Filters
          </button>
        </div>
        {!loadError && filtered.length ? (
          <>
            <div className="managed-student-table-wrap">
              <table className="managed-student-table">
                <caption className="sr-only">Student management list</caption>
                <thead>
                  <tr>
                    <th>Student</th>
                    <th>Student ID</th>
                    <th>Email</th>
                    <th>Phone</th>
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
                      <td>{item.email || '—'}</td>
                      <td>{item.phone || '—'}</td>
                      <td>{item.date}</td>
                      <td>
                        <StatusBadge status={item.status} />
                      </td>
                      <td>
                        <Link className="text-link" href={`/admin/students/${encodeURIComponent(item.id)}`}>
                          View
                        </Link>
                        <button
                          className="text-link"
                          onClick={() => {
                            setModal({ student: item })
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
                  <p>{item.phone || 'No phone on file'}</p>
                  <small>Registered {item.date}</small>
                  <div>
                    <Link className="text-link" href={`/admin/students/${encodeURIComponent(item.id)}`}>
                      View
                    </Link>
                    <button
                      className="text-link"
                      onClick={() => {
                        setModal({ student: item })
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
            <Users />
            <h2>{students.length === 0 ? 'No students yet.' : 'No students match your filters.'}</h2>
            <p>
              {students.length === 0
                ? 'Provisioned student accounts will appear here.'
                : 'Try clearing filters or adjusting your search.'}
            </p>
            {students.length > 0 ? (
              <button className="button" onClick={clear}>
                Clear Filters
              </button>
            ) : null}
          </div>
        ) : null}
        {modal && (
          <StudentFormModal
            student={modal.student}
            onClose={() => setModal(null)}
            onSaved={(save) => {
              setModal(null)
              setNotice({ tone: 'success', text: save.result.message })
            }}
          />
        )}
      </section>
    </>
  )
}
