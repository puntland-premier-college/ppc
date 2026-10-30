'use client'

import { ArrowRight, ClipboardCheck } from 'lucide-react'
import Link from 'next/link'
import { useMemo, useState } from 'react'

import { NavButton } from '@/components/shared/nav-button'
import { Notice } from '@/components/shared/notice'
import { PageHeader } from '@/components/shared/page-header'
import { SearchInput } from '@/components/shared/search-input'
import { StatusBadge } from '@/components/shared/status-badge'
import type { StudentAssignmentListItem } from '@/types/assignment-live'

const BUCKET_LABELS: Record<StudentAssignmentListItem['bucket'], string> = {
  upcoming: 'Upcoming',
  overdue: 'Overdue',
  submitted: 'Submitted',
  late: 'Late',
  graded: 'Graded',
}

export function StudentAssignmentsShell({ children }: { children: React.ReactNode }) {
  return <section className="dashboard-content assignments-page">{children}</section>
}

export function StudentAssignmentsBody({
  items,
  loadError,
}: {
  items: StudentAssignmentListItem[]
  loadError?: string | null
}) {
  const [query, setQuery] = useState('')
  const [bucket, setBucket] = useState('All')

  const filtered = useMemo(
    () =>
      items.filter((item) => {
        const matchesBucket = bucket === 'All' || item.bucket === bucket
        const hay = `${item.title} ${item.courseCode} ${item.courseName}`.toLowerCase()
        return matchesBucket && hay.includes(query.toLowerCase())
      }),
    [items, bucket, query],
  )

  return (
    <>
      <PageHeader
        className="assignments-header"
        eyebrow="My learning"
        title="Assignments"
        description="Published assignments for your enrolled courses."
      />

      {loadError ? <Notice tone="error">{loadError}</Notice> : null}

      <div className="assignment-filters">
        <SearchInput
          value={query}
          onChange={setQuery}
          placeholder="Search assignments"
          label="Search assignments"
        />
        <select
          value={bucket}
          onChange={(event) => setBucket(event.target.value)}
          aria-label="Filter by status"
        >
          <option value="All">All</option>
          <option value="upcoming">Upcoming</option>
          <option value="overdue">Overdue</option>
          <option value="submitted">Submitted</option>
          <option value="late">Late</option>
          <option value="graded">Graded</option>
        </select>
      </div>

      <div className="assignment-table-wrap">
        <table className="assignment-table">
          <caption className="sr-only">My assignments</caption>
          <thead>
            <tr>
              <th>Assignment</th>
              <th>Course</th>
              <th>Due date</th>
              <th>Max points</th>
              <th>Attempt</th>
              <th>Status</th>
              <th>Actions</th>
            </tr>
          </thead>
          <tbody>
            {filtered.map((item) => (
              <tr key={item.id}>
                <td>
                  <strong>{item.title}</strong>
                  <span>{BUCKET_LABELS[item.bucket]}</span>
                </td>
                <td>
                  {item.courseCode} — {item.courseName}
                </td>
                <td>{item.dueLabel}</td>
                <td>{item.maxScore}</td>
                <td>
                  {item.attemptCount}
                  {item.maxAttempts != null ? ` / ${item.maxAttempts}` : ''}
                </td>
                <td>
                  <StatusBadge
                    variant="submission-status"
                    status={item.latestStatusLabel}
                  />
                </td>
                <td>
                  <Link className="text-link" href={`/student/assignments/${item.id}`}>
                    Open <ArrowRight />
                  </Link>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {filtered.length === 0 && !loadError ? (
        <div className="assignment-empty">
          <ClipboardCheck />
          <h2>No assignments</h2>
          <p>Published assignments for your enrollments will appear here.</p>
        </div>
      ) : null}

      <div className="assignment-cards">
        {filtered.map((item) => (
          <article className="assignment-card" key={item.id}>
            <div>
              <StatusBadge
                variant="submission-status"
                status={item.latestStatusLabel}
              />
              <h2>{item.title}</h2>
              <p>
                {item.courseCode} — {item.courseName}
              </p>
            </div>
            <div className="assignment-card-grid">
              <span>
                <b>{item.dueLabel}</b> Due
              </span>
              <span>
                <b>{item.maxScore}</b> Points
              </span>
              <span>
                <b>
                  {item.attemptCount}
                  {item.maxAttempts != null ? `/${item.maxAttempts}` : ''}
                </b>{' '}
                Attempts
              </span>
              <span>
                <b>{BUCKET_LABELS[item.bucket]}</b> State
              </span>
            </div>
            <NavButton className="outline-button" href={`/student/assignments/${item.id}`}>
              Open assignment <ArrowRight />
            </NavButton>
          </article>
        ))}
      </div>
    </>
  )
}
