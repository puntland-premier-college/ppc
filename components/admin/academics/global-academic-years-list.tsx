'use client'

import { CalendarDays } from 'lucide-react'
import { useMemo, useState } from 'react'

import { AcademicsSubNav } from '@/components/admin/academics/academics-subnav'
import { GlobalAcademicYearFormModal } from '@/components/admin/academics/global-academic-year-form-modal'
import { Notice } from '@/components/shared/notice'
import { PageHeader } from '@/components/shared/page-header'
import { SearchInput } from '@/components/shared/search-input'
import { StatGrid } from '@/components/shared/stat-grid'
import { StatusBadge } from '@/components/shared/status-badge'
import type { AdminGlobalAcademicYear } from '@/lib/admin/global-academic-years'

export function AdminGlobalAcademicYears({
  years,
  activeLabel,
  loadError,
}: {
  years: AdminGlobalAcademicYear[]
  activeLabel: string | null
  loadError?: string | null
}) {
  const [query, setQuery] = useState('')
  const [status, setStatus] = useState('All')
  const [modal, setModal] = useState<{ year?: AdminGlobalAcademicYear } | null>(null)
  const [notice, setNotice] = useState<{ text: string; tone: 'success' | 'error' } | null>(null)

  const filtered = useMemo(
    () =>
      years.filter(
        (item) =>
          (status === 'All' || item.status === status) &&
          item.label.toLowerCase().includes(query.toLowerCase()),
      ),
    [years, query, status],
  )

  const stats = useMemo(
    () => [
      { label: 'Total Years', value: String(years.length) },
      { label: 'Active Year', value: activeLabel || '—' },
      {
        label: 'Semesters',
        value: String(years.reduce((sum, item) => sum + item.semesterCount, 0)),
      },
    ],
    [years, activeLabel],
  )

  return (
    <>
      <section className="dashboard-content programs-management-page">
        <PageHeader
          className="admin-page-header"
          eyebrow="Academic administration"
          title="Academic Years"
          description="Central academic calendar shared by all programs. Semesters and offerings hang under these years."
        >
          <button
            className="button"
            type="button"
            onClick={() => {
              setModal({})
              setNotice(null)
            }}
          >
            + Create Academic Year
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
            placeholder="Search year label"
            label="Search academic years"
          />
          <select value={status} onChange={(event) => setStatus(event.target.value)} aria-label="Filter by status">
            <option>All</option>
            <option>Upcoming</option>
            <option>Active</option>
            <option>Completed</option>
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
              <caption className="sr-only">Global academic years</caption>
              <thead>
                <tr>
                  <th>Label</th>
                  <th>Start</th>
                  <th>End</th>
                  <th>Semesters</th>
                  <th>Status</th>
                  <th>Actions</th>
                </tr>
              </thead>
              <tbody>
                {filtered.map((item) => (
                  <tr key={item.id}>
                    <td>
                      <strong>{item.label}</strong>
                    </td>
                    <td>{item.startDateLabel}</td>
                    <td>{item.endDateLabel}</td>
                    <td>{item.semesterCount}</td>
                    <td>
                      <StatusBadge status={item.status} />
                    </td>
                    <td>
                      <button
                        className="text-link"
                        type="button"
                        onClick={() => {
                          setModal({ year: item })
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
            <CalendarDays />
            <h3>No academic years found</h3>
            <p>Create a shared academic year for all programs.</p>
          </div>
        ) : null}
      </section>
      {modal ? (
        <GlobalAcademicYearFormModal
          year={modal.year}
          existingYears={years}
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
