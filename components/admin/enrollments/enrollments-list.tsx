'use client'

import { ClipboardCheck } from 'lucide-react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { useMemo, useState, useTransition } from 'react'

import {
  EnrollmentFormModal,
  type EnrollmentFormSaveResult,
} from '@/components/admin/enrollments/enrollment-form-modal'
import { Modal } from '@/components/shared/modal'
import { Notice } from '@/components/shared/notice'
import { PageHeader } from '@/components/shared/page-header'
import { SearchInput } from '@/components/shared/search-input'
import { StatGrid } from '@/components/shared/stat-grid'
import { StatusBadge } from '@/components/shared/status-badge'
import { setEnrollmentStatus } from '@/lib/admin/enrollment-actions'
import type { EnrollmentFormOptions } from '@/lib/admin/enrollments'
import { getInitials } from '@/lib/format'
import type { Enrollment, EnrollmentStatus } from '@/types'

type StatusAction = {
  label: string
  status: EnrollmentStatus
  confirmTitle: string
  confirmBody: string
}

function tabMatches(tab: string, status: EnrollmentStatus): boolean {
  if (tab === 'All') return true
  if (tab === 'Applications' || tab === 'Pending') return status === 'Pending'
  return status === tab
}

function yearLabel(item: Enrollment): string {
  if (!item.academicYearId) return 'Short Course'
  return item.academicYearName || '—'
}

function semesterLabel(item: Enrollment): string {
  if (!item.academicYearId) return 'Modules'
  return item.semesterName || '—'
}

export function AdminEnrollments({
  enrollments,
  options,
  loadError,
}: {
  enrollments: Enrollment[]
  options: EnrollmentFormOptions
  loadError?: string | null
}) {
  const router = useRouter()
  const [pending, startTransition] = useTransition()
  const [query, setQuery] = useState('')
  const [tab, setTab] = useState('All')
  const [program, setProgram] = useState('All Programs')
  const [year, setYear] = useState('All Years')
  const [semester, setSemester] = useState('All Semesters')
  const [status, setStatus] = useState('All')
  const [modal, setModal] = useState<{ enrollment?: Enrollment } | null>(null)
  const [menuId, setMenuId] = useState<string | null>(null)
  const [statusAction, setStatusAction] = useState<{
    enrollment: Enrollment
    action: StatusAction
  } | null>(null)
  const [notice, setNotice] = useState<{ text: string; tone: 'success' | 'error' } | null>(
    null,
  )

  const yearOptions = useMemo(() => {
    const names = new Set<string>()
    for (const item of options.academicYears) {
      if (item.name) names.add(item.name)
    }
    for (const item of enrollments) {
      if (item.academicYearName) names.add(item.academicYearName)
    }
    return Array.from(names).sort((a, b) => a.localeCompare(b))
  }, [enrollments, options.academicYears])

  const semesterOptions = useMemo(() => {
    const selectedYearIds = new Set(
      options.academicYears
        .filter((item) => year === 'All Years' || item.name === year)
        .map((item) => item.id),
    )
    const names = new Set<string>()
    for (const item of options.semesters) {
      if (year !== 'All Years' && !selectedYearIds.has(item.academicYearId)) continue
      if (item.name) names.add(item.name)
    }
    for (const item of enrollments) {
      if (year !== 'All Years' && yearLabel(item) !== year) continue
      if (item.semesterName) names.add(item.semesterName)
    }
    return Array.from(names).sort((a, b) => a.localeCompare(b))
  }, [enrollments, options.academicYears, options.semesters, year])

  const filtered = useMemo(
    () =>
      enrollments.filter((item) => {
        if (!tabMatches(tab, item.status)) return false
        if (status !== 'All' && item.status !== status) return false
        if (
          program !== 'All Programs' &&
          !(
            (program === 'Bachelor' && item.type === 'Bachelor') ||
            (program === 'Diploma' && item.type === 'Diploma') ||
            (program === 'Short Course' && item.type === 'Short Course')
          )
        ) {
          return false
        }
        if (year !== 'All Years') {
          if (year === 'Short Course') {
            if (item.academicYearId) return false
          } else if (yearLabel(item) !== year) {
            return false
          }
        }
        if (semester !== 'All Semesters') {
          if (semester === 'Modules') {
            if (item.academicYearId) return false
          } else if (semesterLabel(item) !== semester) {
            return false
          }
        }
        const haystack =
          `${item.studentName || ''} ${item.studentId} ${item.id} ${item.studentEmail || ''} ${item.programName || ''}`.toLowerCase()
        return haystack.includes(query.toLowerCase())
      }),
    [enrollments, tab, status, program, year, semester, query],
  )

  const stats = useMemo(() => {
    const active = enrollments.filter((item) => item.status === 'Active').length
    const pendingCount = enrollments.filter((item) => item.status === 'Pending').length
    const completed = enrollments.filter((item) => item.status === 'Completed').length
    return [
      { label: 'Total Enrollments', value: String(enrollments.length) },
      { label: 'Active Enrollments', value: String(active) },
      { label: 'Pending Applications', value: String(pendingCount) },
      { label: 'Completed Enrollments', value: String(completed) },
    ]
  }, [enrollments])

  const clear = () => {
    setQuery('')
    setTab('All')
    setProgram('All Programs')
    setYear('All Years')
    setSemester('All Semesters')
    setStatus('All')
  }

  function actionsFor(item: Enrollment): StatusAction[] {
    const actions: StatusAction[] = []
    if (item.status === 'Pending') {
      actions.push({
        label: 'Admit',
        status: 'Active',
        confirmTitle: 'Admit this application?',
        confirmBody: `Activate enrollment for ${item.studentName || item.studentId}.`,
      })
      actions.push({
        label: 'Reject',
        status: 'Rejected',
        confirmTitle: 'Reject this application?',
        confirmBody: `Mark enrollment for ${item.studentName || item.studentId} as Rejected (cancelled).`,
      })
    }
    if (item.status === 'Active') {
      actions.push({
        label: 'Complete',
        status: 'Completed',
        confirmTitle: 'Mark enrollment completed?',
        confirmBody: `Mark ${item.studentName || item.studentId} as Completed.`,
      })
    }
    return actions
  }

  function handleStatusConfirm() {
    if (!statusAction) return
    const formData = new FormData()
    formData.set('id', statusAction.enrollment.id)
    formData.set('status', statusAction.action.status)

    startTransition(async () => {
      const result = await setEnrollmentStatus(formData)
      if (!result.ok) {
        setNotice({ tone: 'error', text: result.message })
        setStatusAction(null)
        setMenuId(null)
        return
      }
      setStatusAction(null)
      setMenuId(null)
      setNotice({
        tone: result.courseSync?.error ? 'error' : 'success',
        text: result.message,
      })
      router.refresh()
    })
  }

  function handleSaved(result: EnrollmentFormSaveResult) {
    setModal(null)
    setNotice({
      tone: result.courseSync?.error ? 'error' : 'success',
      text: result.message,
    })
  }

  return (
    <>
      <section className="dashboard-content enrollment-page">
        <PageHeader
          className="admin-page-header"
          eyebrow="Academic administration"
          title="Enrollment"
          description="Manage student applications, admissions, and program enrollment."
        >
          <button
            className="button"
            type="button"
            onClick={() => {
              setModal({})
              setNotice(null)
            }}
          >
            + New Enrollment
          </button>
        </PageHeader>
        {loadError ? <Notice tone="error">{loadError}</Notice> : null}
        {notice ? <Notice tone={notice.tone}>{notice.text}</Notice> : null}
        <StatGrid className="student-admin-stats enrollment-stats" items={stats} />
        <div className="enrollment-tabs">
          {['All', 'Applications', 'Pending', 'Active', 'Completed', 'Rejected'].map((item) => (
            <button
              key={item}
              type="button"
              className={tab === item ? 'active' : ''}
              onClick={() => setTab(item)}
            >
              {item}
            </button>
          ))}
        </div>
        <div className="admin-student-filters enrollment-filters">
          <SearchInput
            value={query}
            onChange={setQuery}
            placeholder="Search student, ID, enrollment ID, or email"
            label="Search enrollments"
          />
          <select
            value={program}
            onChange={(event) => setProgram(event.target.value)}
            aria-label="Filter by program"
          >
            <option>All Programs</option>
            <option>Bachelor</option>
            <option>Diploma</option>
            <option>Short Course</option>
          </select>
          <select
            value={year}
            onChange={(event) => {
              setYear(event.target.value)
              setSemester('All Semesters')
            }}
            aria-label="Filter by academic year"
          >
            <option>All Years</option>
            <option>Short Course</option>
            {yearOptions.map((item) => (
              <option key={item}>{item}</option>
            ))}
          </select>
          <select
            value={semester}
            onChange={(event) => setSemester(event.target.value)}
            aria-label="Filter by semester"
          >
            <option>All Semesters</option>
            <option>Modules</option>
            {semesterOptions.map((item) => (
              <option key={item}>{item}</option>
            ))}
          </select>
          <select
            value={status}
            onChange={(event) => setStatus(event.target.value)}
            aria-label="Filter by status"
          >
            <option>All</option>
            <option>Pending</option>
            <option>Active</option>
            <option>Completed</option>
            <option>Rejected</option>
            <option>Suspended</option>
            <option>Withdrawn</option>
          </select>
          <button className="outline-button" type="button" onClick={clear}>
            Clear Filters
          </button>
        </div>
        {!loadError && filtered.length ? (
          <>
            <div className="managed-student-table-wrap">
              <table className="managed-student-table enrollment-table">
                <caption className="sr-only">Enrollment management list</caption>
                <thead>
                  <tr>
                    <th>Student</th>
                    <th>Student ID</th>
                    <th>Program</th>
                    <th>Academic Year</th>
                    <th>Semester</th>
                    <th>Enrollment Date</th>
                    <th>Status</th>
                    <th>Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {filtered.map((item) => {
                    const name = item.studentName || item.studentId
                    const moreActions = actionsFor(item)
                    return (
                      <tr key={item.id}>
                        <td>
                          <span className="admin-student-name">
                            <span className="student-avatar">{getInitials(name)}</span>
                            <strong>{name}</strong>
                          </span>
                          <small className="enrollment-id" title={item.id}>
                            {item.id}
                          </small>
                        </td>
                        <td>{item.studentId}</td>
                        <td>{item.programName || item.programId || '—'}</td>
                        <td>{yearLabel(item)}</td>
                        <td>{semesterLabel(item)}</td>
                        <td>{item.date}</td>
                        <td>
                          <StatusBadge status={item.status} />
                        </td>
                        <td>
                          <Link className="text-link" href={`/admin/enrollments/${item.id}`}>
                            View
                          </Link>
                          <button
                            className="text-link"
                            type="button"
                            onClick={() => {
                              setModal({ enrollment: item })
                              setNotice(null)
                            }}
                          >
                            Edit
                          </button>
                          {moreActions.length ? (
                            <span className="course-more-wrap">
                              <button
                                className="icon-button table-more"
                                type="button"
                                aria-label={`More actions for ${name}`}
                                aria-expanded={menuId === item.id}
                                onClick={() => setMenuId(menuId === item.id ? null : item.id)}
                              >
                                •••
                              </button>
                              {menuId === item.id ? (
                                <div className="course-more-menu" role="menu">
                                  {moreActions.map((action) => (
                                    <button
                                      key={action.label}
                                      type="button"
                                      role="menuitem"
                                      className="text-link"
                                      disabled={pending}
                                      onClick={() => {
                                        setStatusAction({ enrollment: item, action })
                                        setMenuId(null)
                                      }}
                                    >
                                      {action.label}
                                    </button>
                                  ))}
                                </div>
                              ) : null}
                            </span>
                          ) : (
                            <button
                              className="icon-button table-more"
                              type="button"
                              disabled
                              aria-label={`No more actions for ${name}`}
                            >
                              •••
                            </button>
                          )}
                        </td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            </div>
            <div className="managed-student-cards">
              {filtered.map((item) => {
                const name = item.studentName || item.studentId
                return (
                  <article key={item.id}>
                    <div className="program-card-heading">
                      <div>
                        <strong>{name}</strong>
                        <small>
                          {item.studentId} · {item.id}
                        </small>
                      </div>
                      <StatusBadge status={item.status} />
                    </div>
                    <p>{item.programName || item.programId || '—'}</p>
                    <small>
                      {yearLabel(item)} · {semesterLabel(item)} · {item.date}
                    </small>
                    <div>
                      <Link className="text-link" href={`/admin/enrollments/${item.id}`}>
                        View
                      </Link>
                      <button
                        className="text-link"
                        type="button"
                        onClick={() => {
                          setModal({ enrollment: item })
                          setNotice(null)
                        }}
                      >
                        Edit
                      </button>
                      {actionsFor(item).map((action) => (
                        <button
                          key={action.label}
                          className="text-link"
                          type="button"
                          disabled={pending}
                          onClick={() => setStatusAction({ enrollment: item, action })}
                        >
                          {action.label}
                        </button>
                      ))}
                    </div>
                  </article>
                )
              })}
            </div>
          </>
        ) : !loadError ? (
          <div className="managed-student-empty">
            <ClipboardCheck />
            <h2>
              {enrollments.length === 0
                ? 'No enrollments yet'
                : 'No enrollments match your filters.'}
            </h2>
            <p>
              {enrollments.length === 0
                ? 'Create an enrollment to connect an existing student with a program.'
                : 'Try clearing filters or adjusting your search.'}
            </p>
            {enrollments.length === 0 ? (
              <button className="button" type="button" onClick={() => setModal({})}>
                + New Enrollment
              </button>
            ) : (
              <button className="button" type="button" onClick={clear}>
                Clear Filters
              </button>
            )}
          </div>
        ) : null}
        {modal ? (
          <EnrollmentFormModal
            enrollment={modal.enrollment}
            options={options}
            onClose={() => setModal(null)}
            onSaved={handleSaved}
          />
        ) : null}
        {statusAction ? (
          <Modal onClose={pending ? () => undefined : () => setStatusAction(null)}>
            <div className="eyebrow orange-text">Enrollment action</div>
            <h2>{statusAction.action.confirmTitle}</h2>
            <p className="modal-muted">{statusAction.action.confirmBody}</p>
            <div className="modal-actions">
              <button
                className="outline-button"
                type="button"
                disabled={pending}
                onClick={() => setStatusAction(null)}
              >
                Cancel
              </button>
              <button
                className="button"
                type="button"
                disabled={pending}
                onClick={handleStatusConfirm}
              >
                {pending ? 'Updating…' : 'Confirm'}
              </button>
            </div>
          </Modal>
        ) : null}
      </section>
    </>
  )
}
