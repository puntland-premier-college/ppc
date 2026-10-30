'use client'

import { ArrowRight, ArrowUpDown, ClipboardCheck } from 'lucide-react'
import Link from 'next/link'
import { useMemo, useState } from 'react'

import { AssignmentFormModal } from '@/components/instructor/assignments/assignment-form-modal'
import { NavButton } from '@/components/shared/nav-button'
import { Notice } from '@/components/shared/notice'
import { PageHeader } from '@/components/shared/page-header'
import { SearchInput } from '@/components/shared/search-input'
import { StatGrid } from '@/components/shared/stat-grid'
import { StatusBadge } from '@/components/shared/status-badge'
import type {
  AssignmentListItem,
  InstructorOfferingOption,
} from '@/types/assignment-live'

export function InstructorAssignmentsShell({
  children,
}: {
  children: React.ReactNode
}) {
  return <section className="dashboard-content assignments-page">{children}</section>
}

export function InstructorAssignmentsBody({
  items,
  offerings,
  loadError,
}: {
  items: AssignmentListItem[]
  offerings: InstructorOfferingOption[]
  loadError?: string | null
}) {
  const [query, setQuery] = useState('')
  const [status, setStatus] = useState('All')
  const [course, setCourse] = useState('All courses')
  const [sort, setSort] = useState('due')
  const [createOpen, setCreateOpen] = useState(false)

  const courses = useMemo(
    () => [...new Set(items.map((item) => item.courseName))].sort(),
    [items],
  )

  const filtered = items
    .filter(
      (item) =>
        (status === 'All' || item.statusLabel === status) &&
        (course === 'All courses' || item.courseName === course) &&
        `${item.title} ${item.courseName} ${item.courseCode}`
          .toLowerCase()
          .includes(query.toLowerCase()),
    )
    .sort((a, b) =>
      sort === 'name'
        ? a.title.localeCompare(b.title)
        : (a.dueDate ?? '').localeCompare(b.dueDate ?? ''),
    )

  const activeCount = items.filter((i) => i.status === 'published').length
  const pending = items.reduce((sum, i) => sum + i.pendingGradeCount, 0)
  const graded = items.reduce((sum, i) => sum + i.gradedCount, 0)

  return (
    <>
      <PageHeader
        className="assignments-header"
        eyebrow="Assessment workflow"
        title="Assignments"
        description="Create, manage, and grade student assignments for your course offerings."
      >
        <button type="button" className="button" onClick={() => setCreateOpen(true)}>
          + Create Assignment
        </button>
      </PageHeader>

      {loadError ? <Notice tone="error">{loadError}</Notice> : null}

      <StatGrid
        className="assignment-stats"
        items={[
          { label: 'Total Assignments', value: String(items.length) },
          { label: 'Published', value: String(activeCount) },
          { label: 'Pending Grading', value: String(pending) },
          { label: 'Graded Latest Attempts', value: String(graded) },
        ]}
      />

      <div className="assignment-filters">
        <SearchInput
          value={query}
          onChange={setQuery}
          placeholder="Search assignments"
          label="Search assignments"
        />
        <select
          value={course}
          onChange={(event) => setCourse(event.target.value)}
          aria-label="Filter by course"
        >
          <option>All courses</option>
          {courses.map((item) => (
            <option key={item}>{item}</option>
          ))}
        </select>
        <select
          value={status}
          onChange={(event) => setStatus(event.target.value)}
          aria-label="Filter by status"
        >
          <option>All</option>
          <option>Draft</option>
          <option>Published</option>
          <option>Closed</option>
          <option>Archived</option>
        </select>
        <label className="sort-control">
          <ArrowUpDown />
          <span>Sort</span>
          <select
            value={sort}
            onChange={(event) => setSort(event.target.value)}
            aria-label="Sort assignments"
          >
            <option value="due">Due date</option>
            <option value="name">Name</option>
          </select>
        </label>
      </div>

      <div className="assignment-table-wrap">
        <table className="assignment-table">
          <caption className="sr-only">Assignments</caption>
          <thead>
            <tr>
              <th>Assignment</th>
              <th>Course</th>
              <th>Students</th>
              <th>Due date</th>
              <th>Submissions</th>
              <th>Graded</th>
              <th>Status</th>
              <th>Actions</th>
            </tr>
          </thead>
          <tbody>
            {filtered.map((item) => (
              <tr key={item.id}>
                <td>
                  <strong>{item.title}</strong>
                  <span>Assignment</span>
                </td>
                <td>
                  {item.courseCode} — {item.courseName}
                </td>
                <td>{item.studentCount}</td>
                <td>{item.dueLabel}</td>
                <td>
                  {item.submittedCount} / {item.studentCount}
                </td>
                <td>{item.gradedCount}</td>
                <td>
                  <StatusBadge variant="assignment-status" status={item.statusLabel} />
                </td>
                <td>
                  <Link className="text-link" href={`/instructor/assignments/${item.id}`}>
                    Open <ArrowRight />
                  </Link>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {filtered.length === 0 && !loadError && (
        <div className="assignment-empty">
          <ClipboardCheck />
          <h2>No assignments yet</h2>
          <p>Create your first assignment to start assessing your students.</p>
          <button type="button" className="button" onClick={() => setCreateOpen(true)}>
            + Create Assignment
          </button>
        </div>
      )}

      <div className="assignment-cards">
        {filtered.map((item) => (
          <article className="assignment-card" key={item.id}>
            <div>
              <StatusBadge variant="assignment-status" status={item.statusLabel} />
              <h2>{item.title}</h2>
              <p>
                {item.courseCode} — {item.courseName}
              </p>
            </div>
            <div className="assignment-card-grid">
              <span>
                <b>{item.studentCount}</b> Students
              </span>
              <span>
                <b>
                  {item.submittedCount}/{item.studentCount}
                </b>{' '}
                Submitted
              </span>
              <span>
                <b>{item.gradedCount}</b> Graded
              </span>
              <span>
                <b>{item.dueLabel}</b> Due date
              </span>
            </div>
            <NavButton className="outline-button" href={`/instructor/assignments/${item.id}`}>
              Open assignment <ArrowRight />
            </NavButton>
          </article>
        ))}
      </div>

      {createOpen ? (
        <AssignmentFormModal
          mode="create"
          offerings={offerings}
          onClose={() => setCreateOpen(false)}
        />
      ) : null}
    </>
  )
}
