'use client'

import { useState } from 'react'

import { FilterTabs } from '@/components/shared/filter-tabs'
import { PageHeader } from '@/components/shared/page-header'
import { StatGrid } from '@/components/shared/stat-grid'
import { StatusBadge } from '@/components/shared/status-badge'
import { courseResults } from '@/data/assessments'
import { resolveCourseName } from '@/data/resolve'

export function StudentResults() {
  const [filter, setFilter] = useState('All Results')
  const filtered = courseResults.filter(
    (row) => filter === 'All Results' || row.status === filter || (filter === 'Completed' && row.status === 'Passed'),
  )
  return (
    <>
      <section className="dashboard-content results-page">
        <PageHeader
          className="page-title-row results-title"
          eyebrow="Your academic record"
          title="Results"
          description="Track your academic performance and view your results."
        >
          <span className="prototype-note">Prototype data</span>
        </PageHeader>
        <StatGrid
          className="result-summary"
          items={[
            { label: 'Overall average', value: '82.0%', hint: 'GPA equivalent 3.6' },
            { label: 'Courses completed', value: '3', hint: 'of 8 enrolled' },
            { label: 'Exams completed', value: '4', hint: 'this academic year' },
            { label: 'Credits earned', value: '36', hint: 'of 120 credits' },
          ]}
        />
        <section className="results-panel">
          <div className="results-panel-heading">
            <div>
              <div className="eyebrow">Academic performance</div>
              <h2>Course results</h2>
            </div>
            <span className="results-count">{filtered.length} results</span>
          </div>
          <FilterTabs
            className="results-filters"
            label="Filter results"
            options={['All Results', 'Completed', 'In Progress', 'Pending']}
            value={filter}
            onChange={setFilter}
          />
          <div className="results-table-wrap">
            <table className="results-table">
              <caption className="sr-only">Academic course results</caption>
              <thead>
                <tr>
                  <th>Course</th>
                  <th>Academic period</th>
                  <th>Grade</th>
                  <th>Score</th>
                  <th>Status</th>
                </tr>
              </thead>
              <tbody>
                {filtered.map((row) => (
                  <tr key={row.courseCode}>
                    <td>
                      <strong>{resolveCourseName(row.courseCode)}</strong>
                      <span>{row.courseCode}</span>
                    </td>
                    <td>{row.period}</td>
                    <td className="grade-cell">{row.grade}</td>
                    <td>{row.score}</td>
                    <td>
                      <StatusBadge variant="result-status" status={row.status} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
        <section className="performance-panel">
          <div className="results-panel-heading">
            <div>
              <div className="eyebrow">Progress snapshot</div>
              <h2>Course performance</h2>
            </div>
            <span className="results-count">Current academic year</span>
          </div>
          <div className="performance-bars">
            {courseResults
              .filter((row) => row.score !== '—')
              .map((row) => (
                <div className="performance-row" key={row.courseCode}>
                  <div>
                    <span>{resolveCourseName(row.courseCode)}</span>
                    <strong>{row.score}</strong>
                  </div>
                  <div className="progress">
                    <span style={{ width: row.score }} />
                  </div>
                </div>
              ))}
          </div>
        </section>
      </section>
    </>
  )
}
