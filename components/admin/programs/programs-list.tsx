'use client'

import { GraduationCap } from 'lucide-react'
import Link from 'next/link'
import { useMemo, useState } from 'react'

import { AcademicsSubNav } from '@/components/admin/academics/academics-subnav'
import { ProgramFormModal } from '@/components/admin/programs/program-form-modal'
import { Notice } from '@/components/shared/notice'
import { PageHeader } from '@/components/shared/page-header'
import { SearchInput } from '@/components/shared/search-input'
import { StatGrid } from '@/components/shared/stat-grid'
import { StatusBadge } from '@/components/shared/status-badge'
import type { ProgramDepartmentOption } from '@/lib/admin/programs'
import type { Program } from '@/types'

export function AdminPrograms({
  programs,
  departments = [],
  loadError,
  showAcademicsNav = false,
}: {
  programs: Program[]
  departments?: ProgramDepartmentOption[]
  loadError?: string | null
  showAcademicsNav?: boolean
}) {
  const [query, setQuery] = useState('')
  const [type, setType] = useState('All')
  const [status, setStatus] = useState('All')
  const [faculty, setFaculty] = useState('All')
  const [department, setDepartment] = useState('All')
  const [modal, setModal] = useState<{ program?: Program } | null>(null)
  const [notice, setNotice] = useState<{ text: string; tone: 'success' | 'error' } | null>(null)

  const facultyOptions = useMemo(() => {
    const map = new Map<string, string>()
    for (const item of departments) {
      if (item.facultyId) map.set(item.facultyId, `${item.facultyCode} — ${item.facultyName}`)
    }
    for (const item of programs) {
      if (item.facultyId && item.facultyCode) {
        map.set(item.facultyId, `${item.facultyCode} — ${item.facultyName || ''}`)
      }
    }
    return Array.from(map.entries()).sort((a, b) => a[1].localeCompare(b[1]))
  }, [departments, programs])

  const filtered = useMemo(
    () =>
      programs.filter((item) => {
        if (type !== 'All' && item.type !== type) return false
        if (status !== 'All' && item.status !== status) return false
        if (faculty !== 'All' && item.facultyId !== faculty) return false
        if (department === 'Unassigned') {
          if (item.departmentId) return false
        } else if (department !== 'All' && item.departmentId !== department) {
          return false
        }
        return `${item.name} ${item.code} ${item.department} ${item.facultyName || ''}`
          .toLowerCase()
          .includes(query.toLowerCase())
      }),
    [programs, query, type, status, faculty, department],
  )

  const stats = useMemo(() => {
    const bachelor = programs.filter((p) => p.type === 'Bachelor Degree').length
    const diploma = programs.filter((p) => p.type === 'Diploma').length
    const shortCourse = programs.filter((p) => p.type === 'Short Course').length
    return [
      { label: 'Total Programs', value: String(programs.length) },
      { label: 'Bachelor Programs', value: String(bachelor) },
      { label: 'Diploma Programs', value: String(diploma) },
      { label: 'Short Courses', value: String(shortCourse) },
    ]
  }, [programs])

  const clear = () => {
    setQuery('')
    setType('All')
    setStatus('All')
    setFaculty('All')
    setDepartment('All')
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
              setModal({})
              setNotice(null)
            }}
          >
            + Create Program
          </button>
        </PageHeader>
        {showAcademicsNav ? <AcademicsSubNav /> : null}
        {loadError ? <Notice tone="error">{loadError}</Notice> : null}
        {notice ? <Notice tone={notice.tone}>{notice.text}</Notice> : null}
        <StatGrid className="student-admin-stats program-stats" items={stats} />
        <div className="admin-student-filters">
          <SearchInput
            value={query}
            onChange={setQuery}
            placeholder="Search program name or code"
            label="Search programs"
          />
          <select value={type} onChange={(event) => setType(event.target.value)} aria-label="Filter by program type">
            <option>All</option>
            <option>Bachelor Degree</option>
            <option>Diploma</option>
            <option>Short Course</option>
          </select>
          <select
            value={faculty}
            onChange={(event) => setFaculty(event.target.value)}
            aria-label="Filter by faculty"
          >
            <option value="All">All Faculties</option>
            {facultyOptions.map(([id, label]) => (
              <option key={id} value={id}>
                {label}
              </option>
            ))}
          </select>
          <select
            value={department}
            onChange={(event) => setDepartment(event.target.value)}
            aria-label="Filter by department"
          >
            <option value="All">All Departments</option>
            <option value="Unassigned">Unassigned</option>
            {departments.map((item) => (
              <option key={item.id} value={item.id}>
                {item.code} — {item.name}
              </option>
            ))}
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
        {!loadError && filtered.length ? (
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
                        <Link
                          className="text-link"
                          href={`/admin/academics/programs/${encodeURIComponent(item.code)}`}
                        >
                          View
                        </Link>
                        <button
                          className="text-link"
                          onClick={() => {
                            setModal({ program: item })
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
                    <Link
                      className="text-link"
                      href={`/admin/academics/programs/${encodeURIComponent(item.code)}`}
                    >
                      View
                    </Link>
                    <button
                      className="text-link"
                      onClick={() => {
                        setModal({ program: item })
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
            <GraduationCap />
            <h2>{programs.length === 0 ? 'No programs yet' : 'No programs match your filters.'}</h2>
            <p>
              {programs.length === 0
                ? 'Create your first academic program to begin building the PPC learning structure.'
                : 'Try clearing filters or adjusting your search.'}
            </p>
            {programs.length === 0 ? (
              <button className="button" onClick={() => setModal({})}>
                + Create Program
              </button>
            ) : (
              <button className="button" onClick={clear}>
                Clear Filters
              </button>
            )}
          </div>
        ) : null}
        {modal ? (
          <ProgramFormModal
            program={modal.program}
            departments={departments}
            onClose={() => setModal(null)}
            onSaved={(result) => {
              setModal(null)
              setNotice({ tone: 'success', text: result.message })
            }}
          />
        ) : null}
      </section>
    </>
  )
}
