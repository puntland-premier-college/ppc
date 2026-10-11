'use client'

import { ArrowRight, Users } from 'lucide-react'
import Link from 'next/link'
import { useState } from 'react'

import { NavButton } from '@/components/shared/nav-button'
import { PageHeader } from '@/components/shared/page-header'
import { SearchInput } from '@/components/shared/search-input'
import { StatusBadge } from '@/components/shared/status-badge'
import { resolveRosterStudent } from '@/data/resolve'
import { rosterStudents } from '@/data/students'
import { getInitials } from '@/lib/format'

export function InstructorStudents() {
  const [query, setQuery] = useState('')
  const [course, setCourse] = useState('All Courses')
  const [program, setProgram] = useState('All Programs')
  const [progress, setProgress] = useState('All')
  const [status, setStatus] = useState('All')
  const roster = rosterStudents.map(resolveRosterStudent)
  const filtered = roster.filter(
    (item) =>
      (course === 'All Courses' || item.courseName === course) &&
      (program === 'All Programs' || item.programName === program) &&
      (status === 'All' || item.status === status) &&
      (progress === 'All' ||
        (progress === '0–25%' && item.progress <= 25) ||
        (progress === '26–50%' && item.progress >= 26 && item.progress <= 50) ||
        (progress === '51–75%' && item.progress >= 51 && item.progress <= 75) ||
        (progress === '76–100%' && item.progress >= 76)) &&
      `${item.name} ${item.id} ${item.courseName}`.toLowerCase().includes(query.toLowerCase()),
  )
  return (
    <>
      <section className="dashboard-content students-page">
        <PageHeader
          className="students-header"
          eyebrow="Learner analytics"
          title="Students"
          description="View your students and monitor their learning progress."
        />
        <div className="student-stats">
          <div>
            <span>Total Students</span>
            <strong>125</strong>
          </div>
          <div>
            <span>Active Students</span>
            <strong>118</strong>
          </div>
          <div>
            <span>Average Course Progress</span>
            <strong>74%</strong>
          </div>
          <div>
            <span>
              Students At Risk <i className="info-hint">Low recent activity</i>
            </span>
            <strong>12</strong>
          </div>
        </div>
        <div className="student-filters">
          <SearchInput value={query} onChange={setQuery} placeholder="Search students" label="Search students" />
          <select value={course} onChange={(event) => setCourse(event.target.value)} aria-label="Filter by course">
            <option>All Courses</option>
            {[...new Set(roster.map((item) => item.courseName))].map((item) => (
              <option key={item}>{item}</option>
            ))}
          </select>
          <select value={program} onChange={(event) => setProgram(event.target.value)} aria-label="Filter by program">
            <option>All Programs</option>
            {[...new Set(roster.map((item) => item.programName))].map((item) => (
              <option key={item}>{item}</option>
            ))}
          </select>
          <select value={progress} onChange={(event) => setProgress(event.target.value)} aria-label="Filter by progress">
            <option>All</option>
            <option>0–25%</option>
            <option>26–50%</option>
            <option>51–75%</option>
            <option>76–100%</option>
          </select>
          <select value={status} onChange={(event) => setStatus(event.target.value)} aria-label="Filter by status">
            <option>All</option>
            <option>Active</option>
            <option>Inactive</option>
          </select>
        </div>
        <div className="student-table-wrap">
          <table className="student-table">
            <caption className="sr-only">Enrolled students and learning progress</caption>
            <thead>
              <tr>
                <th>Student</th>
                <th>Student ID</th>
                <th>Course</th>
                <th>Program</th>
                <th>Progress</th>
                <th>Assignments</th>
                <th>Last Activity</th>
                <th>Status</th>
                <th>Action</th>
              </tr>
            </thead>
            <tbody>
              {filtered.map((item) => (
                <tr key={item.id}>
                  <td>
                    <span className="student-name-cell">
                      <span className="student-avatar">{getInitials(item.name)}</span>
                      <strong>{item.name}</strong>
                    </span>
                  </td>
                  <td>{item.id}</td>
                  <td>{item.courseName}</td>
                  <td>{item.programName}</td>
                  <td>
                    <div className="student-progress-cell">
                      <strong>{item.progress}%</strong>
                      <div className="progress">
                        <span style={{ width: `${item.progress}%` }} />
                      </div>
                      <small>{item.progress < 40 ? 'Needs attention' : item.progress < 76 ? 'In progress' : 'On track'}</small>
                    </div>
                  </td>
                  <td>{item.assignments}</td>
                  <td>{item.activity}</td>
                  <td>
                    <StatusBadge status={item.status} />
                  </td>
                  <td>
                    <Link className="text-link" href={`/instructor/students/${item.id}`}>
                      View Student <ArrowRight />
                    </Link>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <div className="student-cards">
          {filtered.map((item) => (
            <article className="student-card" key={item.id}>
              <div className="student-card-head">
                <span className="student-avatar">{getInitials(item.name)}</span>
                <div>
                  <strong>{item.name}</strong>
                  <span>{item.id}</span>
                </div>
                <StatusBadge status={item.status} />
              </div>
              <p>{item.courseName}</p>
              <div className="student-card-grid">
                <span>
                  <b>{item.progress}%</b> Progress
                </span>
                <span>
                  <b>{item.assignments}</b> Assignments
                </span>
                <span>
                  <b>{item.activity}</b> Last activity
                </span>
              </div>
              <NavButton className="outline-button" href={`/instructor/students/${item.id}`}>
                View Student <ArrowRight />
              </NavButton>
            </article>
          ))}
        </div>
        {filtered.length === 0 && (
          <div className="student-empty">
            <Users />
            <h2>No students yet</h2>
            <p>Students enrolled in your courses will appear here.</p>
          </div>
        )}
      </section>
    </>
  )
}
