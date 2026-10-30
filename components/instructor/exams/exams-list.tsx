'use client'

import { ArrowRight, ClipboardCheck } from 'lucide-react'
import Link from 'next/link'
import { useMemo, useState } from 'react'

import { ExamFormModal } from '@/components/instructor/exams/exam-form-modal'
import { NavButton } from '@/components/shared/nav-button'
import { PageHeader } from '@/components/shared/page-header'
import { Notice } from '@/components/shared/notice'
import { SearchInput } from '@/components/shared/search-input'
import { StatGrid } from '@/components/shared/stat-grid'
import { StatusBadge } from '@/components/shared/status-badge'
import type {
  InstructorExamListItem,
  InstructorOfferingOption,
} from '@/types/exam-cbt'

export function InstructorExamsShell({
  children,
}: {
  children: React.ReactNode
}) {
  return <section className="dashboard-content assignments-page">{children}</section>
}

export function InstructorExamsBody({
  items,
  offerings,
  loadError,
}: {
  items: InstructorExamListItem[]
  offerings: InstructorOfferingOption[]
  loadError?: string | null
}) {
  const [query, setQuery] = useState('')
  const [status, setStatus] = useState('All')
  const [course, setCourse] = useState('All courses')
  const [createOpen, setCreateOpen] = useState(false)

  const courses = useMemo(
    () => [...new Set(items.map((item) => item.courseName))].sort(),
    [items],
  )

  const filtered = items.filter(
    (item) =>
      (status === 'All' || item.statusLabel === status) &&
      (course === 'All courses' || item.courseName === course) &&
      `${item.title} ${item.courseName} ${item.courseCode}`
        .toLowerCase()
        .includes(query.toLowerCase()),
  )

  const openCount = items.filter((i) => i.status === 'open').length
  const scheduledCount = items.filter((i) => i.status === 'scheduled').length
  const pending = items.reduce((sum, i) => sum + i.pendingGradeCount, 0)

  return (
    <>
      <PageHeader
        className="assignments-header"
        eyebrow="Assessment workflow"
        title="Exams"
        description="Create CBT exams, manage questions, and grade submissions for your course offerings."
      >
        <button type="button" className="button" onClick={() => setCreateOpen(true)}>
          + Create Exam
        </button>
      </PageHeader>

      {loadError ? <Notice tone="error">{loadError}</Notice> : null}

      <StatGrid
        className="assignment-stats"
        items={[
          { label: 'Total Exams', value: String(items.length) },
          { label: 'Scheduled', value: String(scheduledCount) },
          { label: 'Open', value: String(openCount) },
          { label: 'Pending Grading', value: String(pending) },
        ]}
      />

      <div className="assignment-filters">
        <SearchInput
          value={query}
          onChange={setQuery}
          placeholder="Search exams"
          label="Search exams"
        />
        <select
          value={course}
          onChange={(event) => setCourse(event.target.value)}
          aria-label="Filter by course"
        >
          <option>All courses</option>
          {courses.map((name) => (
            <option key={name}>{name}</option>
          ))}
        </select>
        <select
          value={status}
          onChange={(event) => setStatus(event.target.value)}
          aria-label="Filter by status"
        >
          <option>All</option>
          <option>Draft</option>
          <option>Scheduled</option>
          <option>Open</option>
          <option>Closed</option>
          <option>Published</option>
          <option>Cancelled</option>
        </select>
      </div>

      <div className="assignment-table-wrap">
        <table className="assignment-table">
          <caption className="sr-only">Exams</caption>
          <thead>
            <tr>
              <th>Exam</th>
              <th>Course</th>
              <th>Schedule</th>
              <th>Duration</th>
              <th>Questions</th>
              <th>Attempts</th>
              <th>Status</th>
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
                <td>{item.questionCount}</td>
                <td>
                  {item.attemptCount}
                  {item.pendingGradeCount > 0
                    ? ` · ${item.pendingGradeCount} to grade`
                    : ''}
                </td>
                <td>
                  <StatusBadge variant="assignment-status" status={item.statusLabel} />
                </td>
                <td>
                  <Link className="text-link" href={`/instructor/exams/${item.id}`}>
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
          <h2>No exams yet</h2>
          <p>Create your first exam to start assessing students with CBT.</p>
          <button type="button" className="button" onClick={() => setCreateOpen(true)}>
            + Create Exam
          </button>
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
                <b>{item.durationLabel}</b> Duration
              </span>
              <span>
                <b>{item.questionCount}</b> Questions
              </span>
              <span>
                <b>{item.attemptCount}</b> Attempts
              </span>
            </div>
            <NavButton className="outline-button" href={`/instructor/exams/${item.id}`}>
              Open exam <ArrowRight />
            </NavButton>
          </article>
        ))}
      </div>

      {createOpen ? (
        <ExamFormModal
          mode="create"
          offerings={offerings}
          onClose={() => setCreateOpen(false)}
        />
      ) : null}
    </>
  )
}
