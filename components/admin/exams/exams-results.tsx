'use client'

import Link from 'next/link'
import { useMemo, useState } from 'react'

import { ExamFormModal } from '@/components/admin/exams/exam-form-modal'
import { Notice } from '@/components/shared/notice'
import { PageHeader } from '@/components/shared/page-header'
import { SearchInput } from '@/components/shared/search-input'
import { StatGrid } from '@/components/shared/stat-grid'
import { StatusBadge } from '@/components/shared/status-badge'
import type { ExamFormOptions, ExamResultAggregate } from '@/lib/admin/exam-shared'
import type { Exam } from '@/types'

function tabMatches(tab: string, status: Exam['status']): boolean {
  if (tab === 'All Exams') return true
  if (tab === 'Upcoming') return status === 'Scheduled'
  if (tab === 'Ongoing') return status === 'Open'
  if (tab === 'Completed') return status === 'Closed' || status === 'Published'
  return false
}

function formatStat(value: number | null, suffix = ''): string {
  if (value == null || Number.isNaN(value)) return '—'
  return `${value}${suffix}`
}

export function AdminExams({
  exams,
  options,
  resultStats,
  loadError,
}: {
  exams: Exam[]
  options: ExamFormOptions
  resultStats: ExamResultAggregate
  loadError?: string | null
}) {
  const [tab, setTab] = useState('All Exams')
  const [query, setQuery] = useState('')
  const [program, setProgram] = useState('All Programs')
  const [course, setCourse] = useState('All Courses')
  const [year, setYear] = useState('All Years')
  const [semester, setSemester] = useState('All Semesters')
  const [status, setStatus] = useState('All')
  const [modal, setModal] = useState<{ exam?: Exam } | null>(null)
  const [notice, setNotice] = useState<{ text: string; tone: 'success' | 'error' } | null>(
    null,
  )

  const programOptions = useMemo(() => {
    const names = new Set<string>()
    for (const item of exams) {
      if (item.programName) names.add(item.programName)
    }
    return Array.from(names).sort((a, b) => a.localeCompare(b))
  }, [exams])

  const courseOptions = useMemo(() => {
    const codes = new Set<string>()
    for (const item of exams) {
      if (item.courseCode) codes.add(item.courseCode)
    }
    return Array.from(codes).sort((a, b) => a.localeCompare(b))
  }, [exams])

  const yearOptions = useMemo(() => {
    const names = new Set<string>()
    for (const item of exams) {
      if (item.academicYearName) names.add(item.academicYearName)
    }
    return Array.from(names).sort((a, b) => a.localeCompare(b))
  }, [exams])

  const semesterOptions = useMemo(() => {
    const names = new Set<string>()
    for (const item of exams) {
      if (year !== 'All Years' && item.academicYearName !== year) continue
      if (item.semesterName) names.add(item.semesterName)
    }
    return Array.from(names).sort((a, b) => a.localeCompare(b))
  }, [exams, year])

  const filtered = useMemo(
    () =>
      exams.filter((item) => {
        if (!tabMatches(tab, item.status)) return false
        if (status !== 'All' && item.status !== status) return false
        if (program !== 'All Programs' && item.programName !== program) return false
        if (course !== 'All Courses' && item.courseCode !== course) return false
        if (year !== 'All Years' && item.academicYearName !== year) return false
        if (semester !== 'All Semesters' && item.semesterName !== semester) return false
        const haystack =
          `${item.title} ${item.courseCode} ${item.courseName || ''} ${item.programName || ''} ${item.examType || ''}`.toLowerCase()
        return haystack.includes(query.toLowerCase())
      }),
    [exams, tab, status, program, course, year, semester, query],
  )

  const examStats = useMemo(() => {
    const upcoming = exams.filter((item) => item.status === 'Scheduled').length
    const open = exams.filter((item) => item.status === 'Open').length
    const completed = exams.filter(
      (item) => item.status === 'Closed' || item.status === 'Published',
    ).length
    return [
      { label: 'Total Exams', value: String(exams.length) },
      { label: 'Upcoming Exams', value: String(upcoming) },
      { label: 'Open Exams', value: String(open) },
      { label: 'Completed Exams', value: String(completed) },
    ]
  }, [exams])

  const overviewStats = useMemo(
    () => [
      {
        label: 'Average Score',
        value: formatStat(resultStats.averageScore),
      },
      {
        label: 'Highest Score',
        value: formatStat(resultStats.highestScore),
      },
      {
        label: 'Lowest Score',
        value: formatStat(resultStats.lowestScore),
      },
      {
        label: 'Published Results',
        value: String(resultStats.published),
      },
      {
        label: 'Draft Results',
        value: String(resultStats.draft),
      },
      {
        label: 'Results Pending',
        value: String(resultStats.pendingEligible),
      },
    ],
    [resultStats],
  )

  const clear = () => {
    setQuery('')
    setTab('All Exams')
    setProgram('All Programs')
    setCourse('All Courses')
    setYear('All Years')
    setSemester('All Semesters')
    setStatus('All')
  }

  return (
    <>
      <section className="dashboard-content exams-results-page">
        <PageHeader
          className="admin-page-header"
          eyebrow="Academic administration"
          title={<>Exams & Results</>}
          description="Manage exams, assessments, grades, and student academic results."
        >
          <div className="admin-course-actions">
            <button
              className="button"
              type="button"
              onClick={() => {
                setModal({})
                setNotice(null)
              }}
            >
              Create Exam
            </button>
          </div>
        </PageHeader>
        {loadError ? <Notice tone="error">{loadError}</Notice> : null}
        {notice ? <Notice tone={notice.tone}>{notice.text}</Notice> : null}
        <StatGrid className="student-admin-stats exam-stats" items={examStats} />
        <StatGrid className="student-admin-stats result-overview-stats" items={overviewStats} />
        <div className="enrollment-tabs">
          {['All Exams', 'Upcoming', 'Ongoing', 'Completed'].map((item) => (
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
        <div className="admin-student-filters exam-filters">
          <SearchInput
            value={query}
            onChange={setQuery}
            placeholder="Search exams, courses, or programs..."
            label="Search exams"
          />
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
            value={year}
            onChange={(event) => {
              setYear(event.target.value)
              setSemester('All Semesters')
            }}
            aria-label="Filter by academic year"
          >
            <option>All Years</option>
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
            <option>Draft</option>
            <option>Scheduled</option>
            <option>Open</option>
            <option>Closed</option>
            <option>Published</option>
            <option>Cancelled</option>
          </select>
          <button className="outline-button" type="button" onClick={clear}>
            Clear Filters
          </button>
        </div>
        {!loadError && filtered.length ? (
          <div className="managed-student-table-wrap">
            <table className="managed-student-table exams-table">
              <caption className="sr-only">Exams list</caption>
              <thead>
                <tr>
                  <th>Exam</th>
                  <th>Course</th>
                  <th>Type</th>
                  <th>Program</th>
                  <th>Academic Year</th>
                  <th>Semester</th>
                  <th>Exam Date</th>
                  <th>Duration</th>
                  <th>Students</th>
                  <th>Status</th>
                  <th>Actions</th>
                </tr>
              </thead>
              <tbody>
                {filtered.map((item) => (
                  <tr key={item.id}>
                    <td>
                      <strong className="program-name-cell">{item.title}</strong>
                    </td>
                    <td>
                      {item.courseName || '—'} · {item.courseCode}
                    </td>
                    <td>{item.examType || '—'}</td>
                    <td>{item.programName || item.programId || '—'}</td>
                    <td>{item.academicYearName || '—'}</td>
                    <td>{item.semesterName || '—'}</td>
                    <td>{item.date}</td>
                    <td>{item.duration}</td>
                    <td>
                      {item.graded}/{item.students}
                    </td>
                    <td>
                      <StatusBadge status={item.status} />
                    </td>
                    <td>
                      <Link className="text-link" href={`/admin/exams/${item.id}`}>
                        View
                      </Link>
                      <button
                        className="text-link"
                        type="button"
                        onClick={() => {
                          setModal({ exam: item })
                          setNotice(null)
                        }}
                      >
                        Edit
                      </button>
                      <Link className="text-link" href={`/admin/exams/${item.id}`}>
                        Manage Results
                      </Link>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : !loadError ? (
          <div className="managed-student-empty">
            <h2>{exams.length === 0 ? 'No exams yet' : 'No exams match your filters.'}</h2>
            <p>
              {exams.length === 0
                ? 'Create an exam for a course offering to begin collecting results.'
                : 'Try clearing filters or adjusting your search.'}
            </p>
            {exams.length === 0 ? (
              <button className="button" type="button" onClick={() => setModal({})}>
                Create Exam
              </button>
            ) : (
              <button className="button" type="button" onClick={clear}>
                Clear Filters
              </button>
            )}
          </div>
        ) : null}
        {modal ? (
          <ExamFormModal
            exam={modal.exam}
            options={options}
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
