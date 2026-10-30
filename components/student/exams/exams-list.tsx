'use client'

import { ArrowRight, ClipboardCheck } from 'lucide-react'
import Link from 'next/link'
import { useMemo, useState } from 'react'

import { NavButton } from '@/components/shared/nav-button'
import { Notice } from '@/components/shared/notice'
import { PageHeader } from '@/components/shared/page-header'
import { SearchInput } from '@/components/shared/search-input'
import { StatusBadge } from '@/components/shared/status-badge'
import type { StudentExamListItem } from '@/types/exam-cbt'

export function StudentExamsShell({ children }: { children: React.ReactNode }) {
  return <section className="dashboard-content assignments-page">{children}</section>
}

export function StudentExamsBody({
  items,
  loadError,
}: {
  items: StudentExamListItem[]
  loadError?: string | null
}) {
  const [query, setQuery] = useState('')
  const [status, setStatus] = useState('All')

  const filtered = useMemo(
    () =>
      items.filter(
        (item) =>
          (status === 'All' || item.statusLabel === status) &&
          `${item.title} ${item.courseName} ${item.courseCode}`
            .toLowerCase()
            .includes(query.toLowerCase()),
      ),
    [items, query, status],
  )

  return (
    <>
      <PageHeader
        className="assignments-header"
        eyebrow="My learning"
        title="Exams"
        description="Scheduled and open CBT exams for your enrolled courses."
      />

      {loadError ? <Notice tone="error">{loadError}</Notice> : null}

      <div className="assignment-filters">
        <SearchInput
          value={query}
          onChange={setQuery}
          placeholder="Search exams"
          label="Search exams"
        />
        <select
          value={status}
          onChange={(e) => setStatus(e.target.value)}
          aria-label="Filter by status"
        >
          <option>All</option>
          <option>Scheduled</option>
          <option>Open</option>
          <option>Closed</option>
          <option>Published</option>
        </select>
      </div>

      <div className="assignment-table-wrap">
        <table className="assignment-table">
          <caption className="sr-only">My exams</caption>
          <thead>
            <tr>
              <th>Exam</th>
              <th>Course</th>
              <th>Schedule</th>
              <th>Duration</th>
              <th>Exam status</th>
              <th>Your attempt</th>
              <th>Actions</th>
            </tr>
          </thead>
          <tbody>
            {filtered.map((item) => (
              <tr key={item.id}>
                <td>
                  <strong>{item.title}</strong>
                  <span>{item.durationLabel}</span>
                </td>
                <td>
                  {item.courseCode} — {item.courseName}
                </td>
                <td>
                  {item.examDateLabel}
                  <br />
                  <span className="modal-muted">{item.startTimeLabel}</span>
                </td>
                <td>{item.durationLabel}</td>
                <td>
                  <StatusBadge variant="assignment-status" status={item.statusLabel} />
                </td>
                <td>
                  {item.attemptStatusLabel ? (
                    <StatusBadge
                      variant="submission-status"
                      status={item.attemptStatusLabel}
                    />
                  ) : (
                    <span className="modal-muted">Not started</span>
                  )}
                </td>
                <td>
                  <Link className="text-link" href={`/student/exams/${item.id}`}>
                    {item.canResume
                      ? 'Resume'
                      : item.canStart
                        ? 'Open'
                        : 'View'}{' '}
                    <ArrowRight />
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
          <h2>No exams</h2>
          <p>Exams for your enrollments will appear here when scheduled or opened.</p>
        </div>
      ) : null}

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
                <b>{item.examDateLabel}</b> Date
              </span>
              <span>
                <b>{item.startTimeLabel}</b> Start
              </span>
              <span>
                <b>{item.durationLabel}</b> Duration
              </span>
              <span>
                <b>{item.attemptStatusLabel ?? 'Not started'}</b> Attempt
              </span>
            </div>
            <NavButton className="outline-button" href={`/student/exams/${item.id}`}>
              {item.canResume
                ? 'Resume exam'
                : item.canStart
                  ? 'Open exam'
                  : 'View exam'}{' '}
              <ArrowRight />
            </NavButton>
          </article>
        ))}
      </div>
    </>
  )
}
