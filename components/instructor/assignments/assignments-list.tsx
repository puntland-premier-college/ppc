'use client'

import { ArrowRight, ArrowUpDown, ClipboardCheck } from 'lucide-react'
import Link from 'next/link'
import { useState } from 'react'

import { NavButton } from '@/components/shared/nav-button'
import { PageHeader } from '@/components/shared/page-header'
import { SearchInput } from '@/components/shared/search-input'
import { StatGrid } from '@/components/shared/stat-grid'
import { StatusBadge } from '@/components/shared/status-badge'
import { assignments } from '@/data/assessments'
import { resolveCourseName } from '@/data/resolve'

export function InstructorAssignments() {
  const [query, setQuery] = useState('')
  const [status, setStatus] = useState('All')
  const [course, setCourse] = useState('All courses')
  const [sort, setSort] = useState('due')
  const filtered = assignments
    .filter(
      (item) =>
        (status === 'All' || item.status === status) &&
        (course === 'All courses' || resolveCourseName(item.courseCode) === course) &&
        `${item.title} ${resolveCourseName(item.courseCode)}`.toLowerCase().includes(query.toLowerCase()),
    )
    .sort((a, b) => (sort === 'name' ? a.title.localeCompare(b.title) : a.due.localeCompare(b.due)))
  return (
    <>
      <section className="dashboard-content assignments-page">
        <PageHeader
          className="assignments-header"
          eyebrow="Assessment workflow"
          title="Assignments"
          description="Create, manage, and grade student assignments."
        >
          <Link className="button" href={`/instructor/assignments/${assignments[0].id}`}>
            + Create Assignment
          </Link>
        </PageHeader>
        <StatGrid
          className="assignment-stats"
          items={[
            { label: 'Total Assignments', value: '24' },
            { label: 'Active Assignments', value: '18' },
            { label: 'Pending Submissions', value: '25' },
            { label: 'Graded Submissions', value: '146' },
          ]}
        />
        <div className="assignment-filters">
          <SearchInput value={query} onChange={setQuery} placeholder="Search assignments" label="Search assignments" />
          <select value={course} onChange={(event) => setCourse(event.target.value)} aria-label="Filter by course">
            <option>All courses</option>
            {[...new Set(assignments.map((item) => resolveCourseName(item.courseCode)))].map((item) => (
              <option key={item}>{item}</option>
            ))}
          </select>
          <select value={status} onChange={(event) => setStatus(event.target.value)} aria-label="Filter by status">
            <option>All</option>
            <option>Draft</option>
            <option>Published</option>
            <option>Closed</option>
          </select>
          <label className="sort-control">
            <ArrowUpDown />
            <span>Sort</span>
            <select value={sort} onChange={(event) => setSort(event.target.value)} aria-label="Sort assignments">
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
                  <td>{resolveCourseName(item.courseCode)}</td>
                  <td>{item.students}</td>
                  <td>{item.due}</td>
                  <td>
                    {item.submitted} / {item.students}
                  </td>
                  <td>{item.graded}</td>
                  <td>
                    <StatusBadge variant="assignment-status" status={item.status} />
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
        {filtered.length === 0 && (
          <div className="assignment-empty">
            <ClipboardCheck />
            <h2>No assignments yet</h2>
            <p>Create your first assignment to start assessing your students.</p>
            <Link className="button" href={`/instructor/assignments/${assignments[0].id}`}>
              + Create Assignment
            </Link>
          </div>
        )}
        <div className="assignment-cards">
          {filtered.map((item) => (
            <article className="assignment-card" key={item.id}>
              <div>
                <StatusBadge variant="assignment-status" status={item.status} />
                <h2>{item.title}</h2>
                <p>{resolveCourseName(item.courseCode)}</p>
              </div>
              <div className="assignment-card-grid">
                <span>
                  <b>{item.students}</b> Students
                </span>
                <span>
                  <b>
                    {item.submitted}/{item.students}
                  </b>{' '}
                  Submitted
                </span>
                <span>
                  <b>{item.graded}</b> Graded
                </span>
                <span>
                  <b>{item.due}</b> Due date
                </span>
              </div>
              <NavButton className="outline-button" href={`/instructor/assignments/${item.id}`}>
                Open assignment <ArrowRight />
              </NavButton>
            </article>
          ))}
        </div>
      </section>
    </>
  )
}
