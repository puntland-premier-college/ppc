'use client'

import { BookOpen, GraduationCap, PlayCircle, Search } from 'lucide-react'
import { useMemo, useState } from 'react'

import { FilterTabs } from '@/components/shared/filter-tabs'
import { Notice } from '@/components/shared/notice'
import { PageHeader } from '@/components/shared/page-header'
import { StatGrid } from '@/components/shared/stat-grid'
import type { StudentEnrollmentProgram } from '@/types'

const FILTERS = ['All Programs', 'In progress', 'Completed'] as const

export function StudentPrograms({
  programs,
  loadError,
}: {
  programs: StudentEnrollmentProgram[]
  loadError?: string | null
}) {
  const [filter, setFilter] = useState<(typeof FILTERS)[number]>('All Programs')
  const [query, setQuery] = useState('')

  const filtered = useMemo(() => {
    const normalized = query.trim().toLowerCase()
    return programs.filter((program) => {
      const matchesFilter =
        filter === 'All Programs' ||
        (filter === 'In progress' && program.filterStatus === 'In progress') ||
        (filter === 'Completed' && program.filterStatus === 'Completed')
      const haystack =
        `${program.title} ${program.typeLabel} ${program.label} ${program.level} ${program.programCode ?? ''} ${program.statusLabel}`.toLowerCase()
      return matchesFilter && (!normalized || haystack.includes(normalized))
    })
  }, [filter, programs, query])

  const inProgressCount = programs.filter((p) => p.filterStatus === 'In progress').length
  const completedCount = programs.filter((p) => p.filterStatus === 'Completed').length

  return (
    <section className="dashboard-content programs-page">
      <PageHeader
        className="page-title-row"
        eyebrow="Your learning journey"
        title="My Programs"
        description="View your enrollments, status, and course registrations for programs you belong to."
      >
        <div className="search-field compact-search">
          <Search />
          <input
            placeholder="Search programs"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            aria-label="Search enrolled programs"
          />
        </div>
      </PageHeader>

      {loadError ? <Notice tone="error">{loadError}</Notice> : null}

      {!loadError ? (
        <StatGrid
          className="program-summary"
          items={[
            { label: 'Total enrollments', value: programs.length },
            { label: 'In progress', value: inProgressCount },
            { label: 'Completed', value: completedCount },
          ]}
        />
      ) : null}

      {!loadError ? (
        <>
          <div className="programs-toolbar">
            <FilterTabs
              className="program-filters"
              label="Filter programs"
              options={FILTERS}
              value={filter}
              onChange={setFilter}
            />
            <span className="results-count">
              {filtered.length} program{filtered.length === 1 ? '' : 's'}
            </span>
          </div>

          <div className="enrolled-program-grid">
            {filtered.map((program) => (
              <article className="enrolled-program-card" key={program.enrollmentId}>
                <div className={`enrolled-program-art ${program.accent}`}>
                  <span>{program.typeLabel}</span>
                  <GraduationCap aria-hidden />
                </div>
                <div className="enrolled-program-body">
                  <div className="program-card-meta">
                    <span>{program.level}</span>
                    <span className={program.filterStatus === 'Completed' ? 'pill complete' : 'pill'}>
                      {program.statusLabel}
                    </span>
                  </div>
                  <h2>{program.title}</h2>
                  {program.programCode ? (
                    <p className="panel-muted student-program-code">{program.programCode}</p>
                  ) : (
                    <p className="panel-muted student-program-code">
                      Catalog details are not visible for this enrollment.
                    </p>
                  )}
                  <div className="program-progress-label">
                    <span>Overall progress</span>
                    <strong>
                      {program.progressPercent == null ? 'Unavailable' : `${program.progressPercent}%`}
                    </strong>
                  </div>
                  {program.progressPercent == null ? (
                    <div className="progress student-progress-unavailable" aria-hidden="true">
                      <span style={{ width: '0%' }} />
                    </div>
                  ) : (
                    <div
                      className="progress"
                      role="progressbar"
                      aria-valuenow={program.progressPercent}
                      aria-valuemin={0}
                      aria-valuemax={100}
                    >
                      <span style={{ width: `${program.progressPercent}%` }} />
                    </div>
                  )}
                  <div className="program-card-footer">
                    <span>
                      <BookOpen aria-hidden /> {program.courseCount} course
                      {program.courseCount === 1 ? '' : 's'} enrolled
                    </span>
                    <span>
                      <PlayCircle aria-hidden />{' '}
                      {program.nextFocus ?? 'Next lesson unavailable'}
                    </span>
                  </div>
                  {program.continueHref ? (
                    <a className="button continue-button" href={program.continueHref}>
                      Continue learning
                    </a>
                  ) : (
                    <button
                      type="button"
                      className="button continue-button"
                      disabled
                      title={
                        program.courseCount > 0
                          ? 'No published lessons are available for your enrolled courses yet.'
                          : 'You need a course enrollment before you can continue learning.'
                      }
                    >
                      {program.filterStatus === 'Completed'
                        ? 'View program (unavailable)'
                        : 'Continue learning (unavailable)'}
                    </button>
                  )}
                </div>
              </article>
            ))}
          </div>

          {filtered.length === 0 && (
            <div className="program-empty">
              <BookOpen aria-hidden />
              <h2>{programs.length === 0 ? 'No enrollments yet' : 'No programs found'}</h2>
              <p>
                {programs.length === 0
                  ? 'When an administrator enrolls you in a program, it will appear here.'
                  : 'Try a different search or filter.'}
              </p>
            </div>
          )}
        </>
      ) : null}
    </section>
  )
}
