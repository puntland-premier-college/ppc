'use client'

import { CalendarDays } from 'lucide-react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { useMemo, useState, useTransition } from 'react'

import { AcademicYearFormModal } from '@/components/admin/academic/academic-year-form-modal'
import { Modal } from '@/components/shared/modal'
import { Notice } from '@/components/shared/notice'
import { PageHeader } from '@/components/shared/page-header'
import { SearchInput } from '@/components/shared/search-input'
import { StatGrid } from '@/components/shared/stat-grid'
import { StatusBadge } from '@/components/shared/status-badge'
import { updateAcademicYear } from '@/lib/admin/academic-actions'
import type { AcademicProgramOption, AdminAcademicYear } from '@/lib/admin/academic'

export function AdminAcademicYears({
  years,
  programs,
  loadError,
}: {
  years: AdminAcademicYear[]
  programs: AcademicProgramOption[]
  loadError?: string | null
}) {
  const router = useRouter()
  const [pending, startTransition] = useTransition()
  const [query, setQuery] = useState('')
  const [status, setStatus] = useState('All')
  const [modal, setModal] = useState<{ year?: AdminAcademicYear } | null>(null)
  const [archiveYear, setArchiveYear] = useState<AdminAcademicYear | null>(null)
  const [notice, setNotice] = useState<{ text: string; tone: 'success' | 'error' } | null>(null)

  const filtered = useMemo(
    () =>
      years.filter(
        (item) =>
          (status === 'All' || item.status === status) &&
          `${item.name} ${item.programCode} ${item.programName} ${item.yearNumber}`
            .toLowerCase()
            .includes(query.toLowerCase()),
      ),
    [years, query, status],
  )

  const stats = useMemo(() => {
    const active = years.filter((y) => y.status === 'Active').length
    const draft = years.filter((y) => y.status === 'Draft').length
    const archived = years.filter((y) => y.status === 'Archived').length
    return [
      { label: 'Total Years', value: String(years.length) },
      { label: 'Active', value: String(active) },
      { label: 'Draft', value: String(draft) },
      { label: 'Archived', value: String(archived) },
    ]
  }, [years])

  function handleArchive() {
    if (!archiveYear) return
    const formData = new FormData()
    formData.set('id', archiveYear.id)
    formData.set('programId', archiveYear.programId)
    formData.set('name', archiveYear.name)
    formData.set('yearNumber', String(archiveYear.yearNumber))
    formData.set('status', 'Archived')

    startTransition(async () => {
      const result = await updateAcademicYear(formData)
      if (!result.ok) {
        setNotice({ tone: 'error', text: result.message })
        setArchiveYear(null)
        return
      }
      setArchiveYear(null)
      setNotice({ tone: 'success', text: result.message })
      router.refresh()
    })
  }

  return (
    <section className="dashboard-content programs-management-page">
      <PageHeader
        className="admin-page-header"
        eyebrow="Academic management"
        title="Academic Years"
        description="Manage program academic years used for semester placement and course offerings."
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
      {loadError ? <Notice tone="error">{loadError}</Notice> : null}
      {notice ? <Notice tone={notice.tone}>{notice.text}</Notice> : null}
      <StatGrid className="student-admin-stats" items={stats} />
      <div className="admin-student-filters">
        <SearchInput
          value={query}
          onChange={setQuery}
          placeholder="Search year name or program"
          label="Search academic years"
        />
        <select value={status} onChange={(event) => setStatus(event.target.value)} aria-label="Filter by status">
          <option>All</option>
          <option>Active</option>
          <option>Draft</option>
          <option>Archived</option>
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
            <caption className="sr-only">Academic years</caption>
            <thead>
              <tr>
                <th>Academic Year</th>
                <th>Program</th>
                <th>Year Number</th>
                <th>Semesters</th>
                <th>Status</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              {filtered.map((item) => (
                <tr key={item.id}>
                  <td>
                    <strong className="program-name-cell">{item.name}</strong>
                  </td>
                  <td>
                    {item.programName} ({item.programCode})
                  </td>
                  <td>{item.yearNumber}</td>
                  <td>{item.semesterCount}</td>
                  <td>
                    <StatusBadge status={item.status} />
                  </td>
                  <td>
                    <Link className="text-link" href={`/admin/academics/academic-years/${item.id}`}>
                      View
                    </Link>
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
                    <button
                      className="text-link"
                      type="button"
                      disabled={item.status === 'Archived' || pending}
                      onClick={() => setArchiveYear(item)}
                    >
                      Archive
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : !loadError ? (
        <div className="managed-student-empty">
          <CalendarDays />
          <h2>{years.length === 0 ? 'No academic years yet' : 'No academic years match your filters.'}</h2>
          <p>
            {years.length === 0
              ? 'Create an academic year for a program so semesters and course offerings can be placed.'
              : 'Try clearing filters or adjusting your search.'}
          </p>
          {years.length === 0 ? (
            <button className="button" type="button" onClick={() => setModal({})}>
              + Create Academic Year
            </button>
          ) : null}
        </div>
      ) : null}
      {modal ? (
        <AcademicYearFormModal
          year={modal.year}
          programs={programs}
          onClose={() => setModal(null)}
          onSaved={(result) => {
            setModal(null)
            setNotice({ tone: 'success', text: result.message })
          }}
        />
      ) : null}
      {archiveYear ? (
        <Modal onClose={pending ? () => undefined : () => setArchiveYear(null)}>
          <div className="eyebrow orange-text">Academic year action</div>
          <h2>Archive this academic year?</h2>
          <p className="modal-muted">
            This sets {archiveYear.name} to Archived. Semesters and course offerings remain linked; hard delete is not
            available because years may be referenced by other records.
          </p>
          <div className="modal-actions">
            <button className="outline-button" type="button" disabled={pending} onClick={() => setArchiveYear(null)}>
              Cancel
            </button>
            <button className="button" type="button" disabled={pending} onClick={handleArchive}>
              {pending ? 'Archiving…' : 'Archive Year'}
            </button>
          </div>
        </Modal>
      ) : null}
    </section>
  )
}
