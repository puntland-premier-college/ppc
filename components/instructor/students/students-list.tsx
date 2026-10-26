'use client'

import { ArrowRight, Users } from 'lucide-react'
import Link from 'next/link'
import {
  createContext,
  useContext,
  useMemo,
  useState,
  type ReactNode,
} from 'react'

import { NavButton } from '@/components/shared/nav-button'
import { Notice } from '@/components/shared/notice'
import { PageHeader } from '@/components/shared/page-header'
import { SearchInput } from '@/components/shared/search-input'
import { Skeleton, StatValueSkeleton } from '@/components/shared/skeleton'
import { StatusBadge } from '@/components/shared/status-badge'
import { getInitials } from '@/lib/format'
import type {
  InstructorRosterEmptyReason,
  InstructorRosterStats,
  InstructorRosterStudent,
} from '@/types'

type StudentsUiState = {
  query: string
  course: string
  program: string
  progress: string
  status: string
  setQuery: (value: string) => void
  setCourse: (value: string) => void
  setProgram: (value: string) => void
  setProgress: (value: string) => void
  setStatus: (value: string) => void
}

const StudentsUiContext = createContext<StudentsUiState | null>(null)

function useStudentsUi() {
  const ctx = useContext(StudentsUiContext)
  if (!ctx) {
    throw new Error('Students UI controls must be used within InstructorStudentsShell')
  }
  return ctx
}

function progressLabel(progress: number | null) {
  if (progress == null) return 'Unavailable'
  if (progress < 40) return 'Needs attention'
  if (progress < 76) return 'In progress'
  return 'On track'
}

function matchesProgressFilter(progress: number | null, filter: string) {
  if (filter === 'All') return true
  if (progress == null) return filter === 'Unavailable'
  if (filter === '0–25%') return progress <= 25
  if (filter === '26–50%') return progress >= 26 && progress <= 50
  if (filter === '51–75%') return progress >= 51 && progress <= 75
  if (filter === '76–100%') return progress >= 76
  return true
}

/** Static chrome — header stays visible while roster data streams. */
export function InstructorStudentsShell({ children }: { children: ReactNode }) {
  const [query, setQuery] = useState('')
  const [course, setCourse] = useState('All Courses')
  const [program, setProgram] = useState('All Programs')
  const [progress, setProgress] = useState('All')
  const [status, setStatus] = useState('All')

  return (
    <StudentsUiContext.Provider
      value={{
        query,
        course,
        program,
        progress,
        status,
        setQuery,
        setCourse,
        setProgram,
        setProgress,
        setStatus,
      }}
    >
      <section className="dashboard-content students-page">
        <PageHeader
          className="students-header"
          eyebrow="Learner analytics"
          title="Students"
          description="View your students and monitor their learning progress."
        />
        {children}
      </section>
    </StudentsUiContext.Provider>
  )
}

export function InstructorStudentsBodySkeleton() {
  return (
    <>
      <div className="student-stats" aria-busy="true">
        {['Total Students', 'Active Students', 'Average Course Progress', 'Students At Risk'].map(
          (label) => (
            <div key={label}>
              <span>{label}</span>
              <StatValueSkeleton />
            </div>
          ),
        )}
      </div>
      <div className="student-filters" aria-hidden="true">
        <Skeleton className="ppc-skeleton-filter" />
        <Skeleton className="ppc-skeleton-filter ppc-skeleton-filter-sm" />
        <Skeleton className="ppc-skeleton-filter ppc-skeleton-filter-sm" />
        <Skeleton className="ppc-skeleton-filter ppc-skeleton-filter-sm" />
        <Skeleton className="ppc-skeleton-filter ppc-skeleton-filter-sm" />
      </div>
      <div className="student-table-wrap" aria-busy="true" aria-live="polite">
        <table className="student-table">
          <caption className="sr-only">Loading enrolled students</caption>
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
            {Array.from({ length: 6 }, (_, row) => (
              <tr key={row}>
                {Array.from({ length: 9 }, (_, col) => (
                  <td key={col}>
                    <Skeleton className="ppc-skeleton-line" />
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </>
  )
}

function StudentsFilters({
  courseOptions,
  programOptions,
}: {
  courseOptions: string[]
  programOptions: string[]
}) {
  const {
    query,
    course,
    program,
    progress,
    status,
    setQuery,
    setCourse,
    setProgram,
    setProgress,
    setStatus,
  } = useStudentsUi()

  return (
    <div className="student-filters">
      <SearchInput
        value={query}
        onChange={setQuery}
        placeholder="Search students"
        label="Search students"
      />
      <select
        value={course}
        onChange={(event) => setCourse(event.target.value)}
        aria-label="Filter by course"
      >
        <option>All Courses</option>
        {courseOptions.map((item) => (
          <option key={item}>{item}</option>
        ))}
      </select>
      <select
        value={program}
        onChange={(event) => setProgram(event.target.value)}
        aria-label="Filter by program"
      >
        <option>All Programs</option>
        {programOptions.map((item) => (
          <option key={item}>{item}</option>
        ))}
      </select>
      <select
        value={progress}
        onChange={(event) => setProgress(event.target.value)}
        aria-label="Filter by progress"
      >
        <option>All</option>
        <option>Unavailable</option>
        <option>0–25%</option>
        <option>26–50%</option>
        <option>51–75%</option>
        <option>76–100%</option>
      </select>
      <select
        value={status}
        onChange={(event) => setStatus(event.target.value)}
        aria-label="Filter by status"
      >
        <option>All</option>
        <option>Active</option>
        <option>Inactive</option>
      </select>
    </div>
  )
}

function emptyCopy(emptyReason: InstructorRosterEmptyReason | null | undefined) {
  if (emptyReason === 'no_offerings') {
    return {
      title: 'No assigned courses',
      body: 'When an admin assigns you to a course offering, enrolled students will appear here.',
    }
  }
  if (emptyReason === 'no_enrollments') {
    return {
      title: 'No enrolled students',
      body: 'You have assigned course offerings, but no students are enrolled in them yet.',
    }
  }
  return {
    title: 'No students yet',
    body: 'Students enrolled in your courses will appear here.',
  }
}

/** Live stats, filters, and roster after course enrollments load. */
export function InstructorStudentsBody({
  students,
  stats,
  emptyReason,
  loadError,
}: {
  students: InstructorRosterStudent[]
  stats: InstructorRosterStats
  emptyReason?: InstructorRosterEmptyReason | null
  loadError?: string | null
}) {
  const { query, course, program, progress, status } = useStudentsUi()

  const courseOptions = useMemo(
    () => [...new Set(students.map((item) => item.courseName))].sort((a, b) => a.localeCompare(b)),
    [students],
  )
  const programOptions = useMemo(
    () =>
      [...new Set(students.map((item) => item.programName).filter(Boolean))].sort((a, b) =>
        a.localeCompare(b),
      ),
    [students],
  )

  const filtered = useMemo(() => {
    return students.filter(
      (item) =>
        (course === 'All Courses' || item.courseName === course) &&
        (program === 'All Programs' || item.programName === program) &&
        (status === 'All' || item.status === status) &&
        matchesProgressFilter(item.progress, progress) &&
        `${item.name} ${item.id} ${item.courseName} ${item.programName}`
          .toLowerCase()
          .includes(query.toLowerCase()),
    )
  }, [students, course, program, status, progress, query])

  const empty = emptyCopy(emptyReason)

  return (
    <>
      {loadError ? <Notice tone="error">{loadError}</Notice> : null}

      {!loadError ? (
        <div className="student-stats">
          <div>
            <span>Total Students</span>
            <strong>{stats.totalStudents}</strong>
          </div>
          <div>
            <span>Active Students</span>
            <strong>{stats.activeStudents}</strong>
          </div>
          <div>
            <span>Average Course Progress</span>
            <strong>{stats.averageProgress == null ? '—' : `${stats.averageProgress}%`}</strong>
          </div>
          <div>
            <span>
              Students At Risk <i className="info-hint">Inactive enrollments</i>
            </span>
            <strong>{stats.atRiskStudents}</strong>
          </div>
        </div>
      ) : null}

      {!loadError ? (
        <>
          <StudentsFilters courseOptions={courseOptions} programOptions={programOptions} />
          {students.length > 0 ? (
            <>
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
                      <tr key={`${item.id}-${item.courseEnrollmentId}`}>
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
                            <strong>{item.progress == null ? '—' : `${item.progress}%`}</strong>
                            {item.progress != null ? (
                              <div className="progress">
                                <span style={{ width: `${item.progress}%` }} />
                              </div>
                            ) : null}
                            <small>{progressLabel(item.progress)}</small>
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
                  <article className="student-card" key={`card-${item.id}-${item.courseEnrollmentId}`}>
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
                        <b>{item.progress == null ? '—' : `${item.progress}%`}</b> Progress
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
              {filtered.length === 0 ? (
                <div className="student-empty">
                  <Users />
                  <h2>No matching students</h2>
                  <p>No students match your current filters.</p>
                </div>
              ) : null}
            </>
          ) : (
            <div className="student-empty">
              <Users />
              <h2>{empty.title}</h2>
              <p>{empty.body}</p>
            </div>
          )}
        </>
      ) : null}
    </>
  )
}
