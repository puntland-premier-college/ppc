'use client'

import { BookOpen } from 'lucide-react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { useMemo, useState, useTransition } from 'react'

import { CourseFormModal } from '@/components/admin/courses/course-form-modal'
import { Modal } from '@/components/shared/modal'
import { Notice } from '@/components/shared/notice'
import { PageHeader } from '@/components/shared/page-header'
import { SearchInput } from '@/components/shared/search-input'
import { StatGrid } from '@/components/shared/stat-grid'
import { StatusBadge } from '@/components/shared/status-badge'
import { updateCourse } from '@/lib/admin/course-actions'
import {
  mapCourseLevelLabel,
} from '@/lib/admin/course-catalog-fields'
import type { CourseFormOptions } from '@/lib/admin/courses'
import type { Course } from '@/types'

export function AdminCourses({
  courses,
  options,
  loadError,
}: {
  courses: Course[]
  options: CourseFormOptions
  loadError?: string | null
}) {
  const router = useRouter()
  const [pending, startTransition] = useTransition()
  const [query, setQuery] = useState('')
  const [program, setProgram] = useState('All Programs')
  const [status, setStatus] = useState('All')
  const [modal, setModal] = useState<{ course?: Course } | null>(null)
  const [menuCode, setMenuCode] = useState<string | null>(null)
  const [archiveCourse, setArchiveCourse] = useState<Course | null>(null)
  const [notice, setNotice] = useState<{ text: string; tone: 'success' | 'error' } | null>(null)

  const filtered = useMemo(
    () =>
      courses.filter((item) => {
        const programOk =
          program === 'All Programs' ||
          (program === 'Bachelor programs' && item.programType === 'Bachelor Degree') ||
          (program === 'Diploma programs' && item.programType === 'Diploma') ||
          (program === 'Short Courses' && item.programType === 'Short Course')
        const statusOk =
          status === 'All' ||
          item.status === status ||
          (status === 'Inactive' && item.status === 'Draft')
        const queryOk = `${item.name} ${item.code}`.toLowerCase().includes(query.toLowerCase())
        return programOk && statusOk && queryOk
      }),
    [courses, program, status, query],
  )

  const stats = useMemo(() => {
    const active = courses.filter((c) => c.status === 'Active').length
    const inactive = courses.filter(
      (c) => c.status === 'Inactive' || c.status === 'Draft',
    ).length
    const archived = courses.filter((c) => c.status === 'Archived').length
    return [
      { label: 'Total Courses', value: String(courses.length) },
      { label: 'Active Courses', value: String(active) },
      { label: 'Inactive Courses', value: String(inactive) },
      { label: 'Archived Courses', value: String(archived) },
    ]
  }, [courses])

  const clear = () => {
    setQuery('')
    setProgram('All Programs')
    setStatus('All')
  }

  function handleArchive() {
    if (!archiveCourse) return
    const formData = new FormData()
    formData.set('code', archiveCourse.code)
    formData.set('name', archiveCourse.name)
    formData.set('description', archiveCourse.description || '')
    formData.set('credits', archiveCourse.credits != null ? String(archiveCourse.credits) : '')
    formData.set('status', 'Archived')

    startTransition(async () => {
      const result = await updateCourse(formData)
      if (!result.ok) {
        setNotice({ tone: 'error', text: result.message })
        setArchiveCourse(null)
        return
      }
      setArchiveCourse(null)
      setMenuCode(null)
      setNotice({ tone: 'success', text: result.message })
      router.refresh()
    })
  }

  return (
    <>
      <section className="dashboard-content courses-management-page">
        <PageHeader
          className="admin-page-header"
          eyebrow="Course administration"
          title="Courses"
          description="Create and manage courses across PPC academic programs."
        >
          <button
            className="button"
            type="button"
            onClick={() => {
              setModal({})
              setNotice(null)
            }}
          >
            + Create Course
          </button>
        </PageHeader>
        {loadError ? <Notice tone="error">{loadError}</Notice> : null}
        {notice ? <Notice tone={notice.tone}>{notice.text}</Notice> : null}
        <StatGrid className="student-admin-stats course-stats" items={stats} />
        <div className="admin-student-filters">
          <SearchInput
            value={query}
            onChange={setQuery}
            placeholder="Search course name or code"
            label="Search courses"
          />
          <select value={program} onChange={(event) => setProgram(event.target.value)} aria-label="Filter by program">
            <option>All Programs</option>
            <option>Bachelor programs</option>
            <option>Diploma programs</option>
            <option>Short Courses</option>
          </select>
          <select disabled aria-label="Filter by department" defaultValue="All Departments" title="Department is not stored on courses">
            <option>All Departments</option>
          </select>
          <select value={status} onChange={(event) => setStatus(event.target.value)} aria-label="Filter by status">
            <option>All</option>
            <option>Active</option>
            <option>Inactive</option>
            <option>Archived</option>
          </select>
          <button className="outline-button" type="button" onClick={clear}>
            Clear Filters
          </button>
        </div>
        {!loadError && filtered.length ? (
          <>
            <div className="managed-student-table-wrap">
              <table className="managed-student-table courses-table">
                <caption className="sr-only">Course management list</caption>
                <thead>
                  <tr>
                    <th>Course</th>
                    <th>Course Code</th>
                    <th>Credits</th>
                    <th>Level</th>
                    <th>Program</th>
                    <th>Instructor</th>
                    <th>Status</th>
                    <th>Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {filtered.map((item) => (
                    <tr key={item.code}>
                      <td>
                        <strong className="program-name-cell">{item.name}</strong>
                        {item.shortDescription ? (
                          <small className="course-list-blurb">{item.shortDescription}</small>
                        ) : null}
                      </td>
                      <td>{item.code}</td>
                      <td>{item.credits != null ? item.credits : '—'}</td>
                      <td>{mapCourseLevelLabel(item.level)}</td>
                      <td>{item.programName || '—'}</td>
                      <td>{item.instructorName || '—'}</td>
                      <td>
                        <StatusBadge status={item.status === 'Draft' ? 'Inactive' : item.status} />
                      </td>
                      <td>
                        <Link className="text-link" href={`/admin/courses/${encodeURIComponent(item.code)}`}>
                          View
                        </Link>
                        <button
                          className="text-link"
                          type="button"
                          onClick={() => {
                            setModal({ course: item })
                            setNotice(null)
                          }}
                        >
                          Edit
                        </button>
                        <span className="course-more-wrap">
                          <button
                            className="icon-button table-more"
                            type="button"
                            aria-label={`More actions for ${item.name}`}
                            aria-expanded={menuCode === item.code}
                            onClick={() => setMenuCode(menuCode === item.code ? null : item.code)}
                          >
                            •••
                          </button>
                          {menuCode === item.code ? (
                            <div className="course-more-menu" role="menu">
                              <button
                                type="button"
                                role="menuitem"
                                className="text-link"
                                disabled={item.status === 'Archived' || pending}
                                onClick={() => {
                                  setArchiveCourse(item)
                                  setMenuCode(null)
                                }}
                              >
                                Archive
                              </button>
                            </div>
                          ) : null}
                        </span>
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
                        {item.code} · {item.programName || '—'}
                      </small>
                    </div>
                    <StatusBadge status={item.status} />
                  </div>
                  <p>
                    {item.placement} · {item.instructorName || '—'}
                  </p>
                  <small>
                    {item.students} students · {item.lessons} lessons
                  </small>
                  <div>
                    <Link className="text-link" href={`/admin/courses/${encodeURIComponent(item.code)}`}>
                      View
                    </Link>
                    <button
                      className="text-link"
                      type="button"
                      onClick={() => {
                        setModal({ course: item })
                        setNotice(null)
                      }}
                    >
                      Edit
                    </button>
                    <button
                      className="text-link"
                      type="button"
                      disabled={item.status === 'Archived' || pending}
                      onClick={() => setArchiveCourse(item)}
                    >
                      Archive
                    </button>
                  </div>
                </article>
              ))}
            </div>
          </>
        ) : !loadError ? (
          <div className="managed-student-empty">
            <BookOpen />
            <h2>{courses.length === 0 ? 'No courses yet' : 'No courses match your filters.'}</h2>
            <p>
              {courses.length === 0
                ? 'Create your first course to begin building the PPC learning catalog.'
                : 'Try clearing filters or adjusting your search.'}
            </p>
            {courses.length === 0 ? (
              <button className="button" type="button" onClick={() => setModal({})}>
                + Create Course
              </button>
            ) : (
              <button className="button" type="button" onClick={clear}>
                Clear Filters
              </button>
            )}
          </div>
        ) : null}
        {modal ? (
          <CourseFormModal
            course={modal.course}
            options={options}
            onClose={() => setModal(null)}
            onSaved={(result) => {
              setModal(null)
              setNotice({ tone: 'success', text: result.message })
            }}
          />
        ) : null}
        {archiveCourse ? (
          <Modal onClose={pending ? () => undefined : () => setArchiveCourse(null)}>
            <div className="eyebrow orange-text">Course action</div>
            <h2>Archive this course?</h2>
            <p className="modal-muted">
              This will set {archiveCourse.name} ({archiveCourse.code}) status to Archived. Existing offerings are not
              removed.
            </p>
            <div className="modal-actions">
              <button
                className="outline-button"
                type="button"
                disabled={pending}
                onClick={() => setArchiveCourse(null)}
              >
                Cancel
              </button>
              <button className="button" type="button" disabled={pending} onClick={handleArchive}>
                {pending ? 'Archiving…' : 'Archive Course'}
              </button>
            </div>
          </Modal>
        ) : null}
      </section>
    </>
  )
}
