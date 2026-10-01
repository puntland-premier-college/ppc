'use client'

import { ArrowRight, BookOpen, GraduationCap, PlayCircle, Search } from 'lucide-react'
import Link from 'next/link'
import { useState } from 'react'

import { FilterTabs } from '@/components/shared/filter-tabs'
import { PageHeader } from '@/components/shared/page-header'
import { StatGrid } from '@/components/shared/stat-grid'
import { studentPrograms } from '@/data/students'

export function StudentPrograms() {
  const [filter, setFilter] = useState('All Programs')
  const [query, setQuery] = useState('')
  const filtered = studentPrograms.filter((program) => {
    const matchesFilter = filter === 'All Programs' || program.status === filter
    return matchesFilter && `${program.title} ${program.type}`.toLowerCase().includes(query.toLowerCase())
  })
  return (
    <>
      <section className="dashboard-content programs-page">
        <PageHeader
          className="page-title-row"
          eyebrow="Your learning journey"
          title="My Programs"
          description="View your enrolled programs and continue your learning journey."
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
        <StatGrid
          className="program-summary"
          items={[
            { label: 'Total programs', value: studentPrograms.length },
            { label: 'In progress', value: studentPrograms.filter((program) => program.status === 'In progress').length },
            { label: 'Completed', value: studentPrograms.filter((program) => program.status === 'Completed').length },
          ]}
        />
        <div className="programs-toolbar">
          <FilterTabs
            className="program-filters"
            label="Filter programs"
            options={['All Programs', 'In progress', 'Completed']}
            value={filter}
            onChange={setFilter}
          />
          <span className="results-count">
            {filtered.length} program{filtered.length === 1 ? '' : 's'}
          </span>
        </div>
        <div className="enrolled-program-grid">
          {filtered.map((program) => (
            <article className="enrolled-program-card" key={program.title}>
              <div className={`enrolled-program-art ${program.accent}`}>
                <span>{program.type}</span>
                <GraduationCap />
              </div>
              <div className="enrolled-program-body">
                <div className="program-card-meta">
                  <span>{program.level}</span>
                  <span className={program.status === 'Completed' ? 'pill complete' : 'pill'}>{program.status}</span>
                </div>
                <h2>{program.title}</h2>
                <div className="program-progress-label">
                  <span>Overall progress</span>
                  <strong>{program.progress}%</strong>
                </div>
                <div className="progress">
                  <span style={{ width: `${program.progress}%` }} />
                </div>
                <div className="program-card-footer">
                  <span>
                    <BookOpen /> {program.courses} courses
                  </span>
                  <span>
                    <PlayCircle /> {program.next}
                  </span>
                </div>
                <Link className="button continue-button" href="/student">
                  {program.status === 'Completed' ? 'View program' : 'Continue learning'} <ArrowRight />
                </Link>
              </div>
            </article>
          ))}
        </div>
        {filtered.length === 0 && (
          <div className="program-empty">
            <BookOpen />
            <h2>No programs found</h2>
            <p>Try a different search or filter.</p>
          </div>
        )}
      </section>
    </>
  )
}
