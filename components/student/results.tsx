'use client'

import { FileText } from 'lucide-react'
import { useMemo, useState } from 'react'

import { FilterTabs } from '@/components/shared/filter-tabs'
import { Notice } from '@/components/shared/notice'
import { PageHeader } from '@/components/shared/page-header'
import { StatGrid } from '@/components/shared/stat-grid'
import { StatusBadge } from '@/components/shared/status-badge'
import type { ExamResult } from '@/types'

export function StudentResults({
  results,
  loadError,
}: {
  results: ExamResult[]
  loadError?: string | null
}) {
  const [filter, setFilter] = useState('All Results')
  const [course, setCourse] = useState('All courses')

  const courses = useMemo(
    () =>
      [...new Set(results.map((row) => row.courseName || row.courseCode).filter(Boolean))]
        .map(String)
        .sort(),
    [results],
  )

  const filtered = useMemo(() => {
    return results.filter((row) => {
      const matchesFilter =
        filter === 'All Results' ||
        (filter === 'Published' && row.status === 'Published') ||
        (filter === 'With feedback' && Boolean(row.remarks?.trim()))
      const courseLabel = row.courseName || row.courseCode || ''
      const matchesCourse = course === 'All courses' || courseLabel === course
      return matchesFilter && matchesCourse
    })
  }, [filter, course, results])

  const average = useMemo(() => {
    const scores = results
      .map((row) => row.scoreValue)
      .filter((value): value is number => value != null && Number.isFinite(value))
    if (!scores.length) return null
    return Math.round((scores.reduce((a, b) => a + b, 0) / scores.length) * 10) / 10
  }, [results])

  const highest = useMemo(() => {
    const scores = results
      .map((row) => row.scoreValue)
      .filter((value): value is number => value != null && Number.isFinite(value))
    if (!scores.length) return null
    return Math.max(...scores)
  }, [results])

  return (
    <section className="dashboard-content results-page">
      <PageHeader
        className="page-title-row results-title"
        eyebrow="Your academic record"
        title="Results"
        description="Published exam results for courses you are enrolled in, including online CBT exams. Draft and withheld scores stay hidden."
      />
      {loadError ? <Notice tone="error">{loadError}</Notice> : null}
      <StatGrid
        className="result-summary"
        items={[
          {
            label: 'Published results',
            value: String(results.length),
            hint: 'Visible after publication',
          },
          {
            label: 'Average score',
            value: average == null ? '—' : String(average),
            hint: 'Across published exams',
          },
          {
            label: 'Highest score',
            value: highest == null ? '—' : String(highest),
            hint: 'Published only',
          },
          {
            label: 'Courses covered',
            value: String(new Set(results.map((row) => row.courseCode).filter(Boolean)).size),
            hint: 'With published results',
          },
        ]}
      />
      <section className="results-panel">
        <div className="results-panel-heading">
          <div>
            <div className="eyebrow">Academic performance</div>
            <h2>Exam results</h2>
          </div>
          <span className="results-count">{filtered.length} results</span>
        </div>
        <div className="results-toolbar">
          <FilterTabs
            className="results-filters"
            label="Filter results"
            options={['All Results', 'Published', 'With feedback']}
            value={filter}
            onChange={setFilter}
          />
          {courses.length > 0 ? (
            <select
              value={course}
              onChange={(event) => setCourse(event.target.value)}
              aria-label="Filter by course"
              className="results-course-filter"
            >
              <option>All courses</option>
              {courses.map((name) => (
                <option key={name}>{name}</option>
              ))}
            </select>
          ) : null}
        </div>
        {!loadError && filtered.length ? (
          <>
            <div className="results-table-wrap">
              <table className="results-table">
                <caption className="sr-only">Published exam results</caption>
                <thead>
                  <tr>
                    <th>Exam</th>
                    <th>Course</th>
                    <th>Program</th>
                    <th>Date</th>
                    <th>Marks</th>
                    <th>%</th>
                    <th>Grade</th>
                    <th>Feedback</th>
                    <th>Status</th>
                  </tr>
                </thead>
                <tbody>
                  {filtered.map((row) => (
                    <tr key={row.id || `${row.examId}-${row.studentId}`}>
                      <td>
                        <strong>{row.examTitle || row.examId}</strong>
                      </td>
                      <td>
                        <strong>{row.courseName || row.courseCode || '—'}</strong>
                        <span>
                          {row.courseCode}
                          {row.semesterName ? ` · ${row.semesterName}` : ''}
                        </span>
                      </td>
                      <td>{row.programName || '—'}</td>
                      <td>{row.examDate || '—'}</td>
                      <td>
                        {row.scoreValue != null && row.maxScore != null
                          ? `${row.scoreValue} / ${row.maxScore}`
                          : row.score || '—'}
                      </td>
                      <td>
                        {row.percentage != null ? `${row.percentage}%` : '—'}
                      </td>
                      <td className="grade-cell">{row.grade || '—'}</td>
                      <td>
                        {row.remarks?.trim() ? (
                          <span className="results-feedback">{row.remarks}</span>
                        ) : (
                          '—'
                        )}
                      </td>
                      <td>
                        <StatusBadge variant="result-status" status={row.status} />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <div className="student-results-cards" aria-label="Published exam results">
              {filtered.map((row) => (
                <article
                  className="student-result-card"
                  key={`card-${row.id || `${row.examId}-${row.studentId}`}`}
                >
                  <div className="student-result-card-top">
                    <h3>{row.examTitle || row.examId}</h3>
                    <StatusBadge variant="result-status" status={row.status} />
                  </div>
                  <p>
                    {row.courseName || row.courseCode || '—'}
                    {row.courseCode ? ` · ${row.courseCode}` : ''}
                    {row.semesterName ? ` · ${row.semesterName}` : ''}
                  </p>
                  <div className="student-result-card-grid">
                    <div>
                      <span>Program</span>
                      <strong>{row.programName || '—'}</strong>
                    </div>
                    <div>
                      <span>Date</span>
                      <strong>{row.examDate || '—'}</strong>
                    </div>
                    <div>
                      <span>Marks</span>
                      <strong>
                        {row.scoreValue != null && row.maxScore != null
                          ? `${row.scoreValue} / ${row.maxScore}`
                          : row.score || '—'}
                      </strong>
                    </div>
                    <div>
                      <span>Percentage</span>
                      <strong>
                        {row.percentage != null ? `${row.percentage}%` : '—'}
                      </strong>
                    </div>
                    <div>
                      <span>Grade</span>
                      <strong>{row.grade || '—'}</strong>
                    </div>
                    <div>
                      <span>Feedback</span>
                      <strong>{row.remarks?.trim() || '—'}</strong>
                    </div>
                  </div>
                </article>
              ))}
            </div>
          </>
        ) : !loadError ? (
          <div className="student-results-empty">
            <FileText aria-hidden />
            <h3>No published results yet</h3>
            <p>
              When an instructor or administrator publishes an exam result for a
              course you are enrolled in — including online CBT exams — it will
              appear here. Draft and withheld scores stay hidden until they are
              published.
            </p>
          </div>
        ) : null}
      </section>
    </section>
  )
}
