'use client'

import { BookOpen } from 'lucide-react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { useMemo, useState, useTransition } from 'react'

import { SemesterFormModal } from '@/components/admin/academic/semester-form-modal'
import { AcademicsSubNav } from '@/components/admin/academics/academics-subnav'
import { Modal } from '@/components/shared/modal'
import { Notice } from '@/components/shared/notice'
import { PageHeader } from '@/components/shared/page-header'
import { SearchInput } from '@/components/shared/search-input'
import { StatGrid } from '@/components/shared/stat-grid'
import { StatusBadge } from '@/components/shared/status-badge'
import { updateSemester } from '@/lib/admin/academic-actions'
import type { AcademicYearOption, AdminSemester } from '@/lib/admin/academic'
import { formatSemesterDates } from '@/lib/admin/curriculum-shared'

export function AdminSemesters({
  semesters,
  years,
  loadError,
}: {
  semesters: AdminSemester[]
  years: AcademicYearOption[]
  loadError?: string | null
}) {
  const router = useRouter()
  const [pending, startTransition] = useTransition()
  const [query, setQuery] = useState('')
  const [status, setStatus] = useState('All')
  const [modal, setModal] = useState<{ semester?: AdminSemester } | null>(null)
  const [archiveSemester, setArchiveSemester] = useState<AdminSemester | null>(null)
  const [notice, setNotice] = useState<{ text: string; tone: 'success' | 'error' } | null>(null)

  const filtered = useMemo(
    () =>
      semesters.filter(
        (item) =>
          (status === 'All' || item.status === status) &&
          `${item.name} ${item.academicYearName} ${item.programCode} ${item.programName}`
            .toLowerCase()
            .includes(query.toLowerCase()),
      ),
    [semesters, query, status],
  )

  const stats = useMemo(() => {
    const active = semesters.filter((s) => s.status === 'Active').length
    const draft = semesters.filter((s) => s.status === 'Draft').length
    const archived = semesters.filter((s) => s.status === 'Archived').length
    return [
      { label: 'Total Semesters', value: String(semesters.length) },
      { label: 'Active', value: String(active) },
      { label: 'Draft', value: String(draft) },
      { label: 'Archived', value: String(archived) },
    ]
  }, [semesters])

  function handleArchive() {
    if (!archiveSemester) return
    const formData = new FormData()
    formData.set('id', archiveSemester.id)
    formData.set('academicYearId', archiveSemester.academicYearId)
    formData.set('name', archiveSemester.name)
    formData.set('semesterNumber', String(archiveSemester.semesterNumber))
    formData.set('status', 'Archived')

    startTransition(async () => {
      const result = await updateSemester(formData)
      if (!result.ok) {
        setNotice({ tone: 'error', text: result.message })
        setArchiveSemester(null)
        return
      }
      setArchiveSemester(null)
      setNotice({ tone: 'success', text: result.message })
      router.refresh()
    })
  }

  return (
    <section className="dashboard-content programs-management-page">
      <PageHeader
        className="admin-page-header"
        eyebrow="Academic management"
        title="Semesters"
        description="Manage semesters within academic years for course offering placement."
      >
        <button
          className="button"
          type="button"
          onClick={() => {
            setModal({})
            setNotice(null)
          }}
        >
          + Create Semester
        </button>
      </PageHeader>
      <AcademicsSubNav />
      {loadError ? <Notice tone="error">{loadError}</Notice> : null}
      {notice ? <Notice tone={notice.tone}>{notice.text}</Notice> : null}
      <StatGrid className="student-admin-stats" items={stats} />
      <div className="admin-student-filters">
        <SearchInput
          value={query}
          onChange={setQuery}
          placeholder="Search semester, year, or program"
          label="Search semesters"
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
            <caption className="sr-only">Semesters</caption>
            <thead>
              <tr>
                <th>Semester</th>
                <th>Academic Year</th>
                <th>Number</th>
                <th>Dates</th>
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
                    <strong className="program-name-cell">{item.name}</strong>
                  </td>
                  <td>{item.academicYearName}</td>
                  <td>{item.semesterNumber}</td>
                  <td className="semester-dates-cell">{formatSemesterDates(item.startDate, item.endDate) || 'Not set'}</td>
                  <td>{item.courseCount}</td>
                  <td>{item.studentCount}</td>
                  <td>
                    <StatusBadge status={item.status} />
                  </td>
                  <td>
                    <Link className="text-link" href={`/admin/academics/semesters/${item.id}`}>
                      View
                    </Link>
                    <button
                      className="text-link"
                      type="button"
                      onClick={() => {
                        setModal({ semester: item })
                        setNotice(null)
                      }}
                    >
                      Edit
                    </button>
                    <button
                      className="text-link"
                      type="button"
                      disabled={item.status === 'Archived' || pending}
                      onClick={() => setArchiveSemester(item)}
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
          <BookOpen />
          <h2>{semesters.length === 0 ? 'No semesters yet' : 'No semesters match your filters.'}</h2>
          <p>
            {semesters.length === 0
              ? years.length === 0
                ? 'Create an academic year first, then add semesters for course placement.'
                : 'Create a semester under an academic year to enable course offerings.'
              : 'Try clearing filters or adjusting your search.'}
          </p>
          {semesters.length === 0 ? (
            <button className="button" type="button" onClick={() => setModal({})}>
              + Create Semester
            </button>
          ) : null}
        </div>
      ) : null}
      {modal ? (
        <SemesterFormModal
          semester={modal.semester}
          years={years}
          semesters={semesters}
          onClose={() => setModal(null)}
          onSaved={(result) => {
            setModal(null)
            setNotice({ tone: 'success', text: result.message })
          }}
        />
      ) : null}
      {archiveSemester ? (
        <Modal onClose={pending ? () => undefined : () => setArchiveSemester(null)}>
          <div className="eyebrow orange-text">Semester action</div>
          <h2>Archive this semester?</h2>
          <p className="modal-muted">
            This sets {archiveSemester.name} to Archived.
            {archiveSemester.offeringCount > 0
              ? ` It is referenced by ${archiveSemester.offeringCount} course offering(s); hard delete is not available.`
              : ' Hard delete is not available under the current schema and grants.'}
          </p>
          <div className="modal-actions">
            <button
              className="outline-button"
              type="button"
              disabled={pending}
              onClick={() => setArchiveSemester(null)}
            >
              Cancel
            </button>
            <button className="button" type="button" disabled={pending} onClick={handleArchive}>
              {pending ? 'Archiving…' : 'Archive Semester'}
            </button>
          </div>
        </Modal>
      ) : null}
    </section>
  )
}
