'use client'

import { ArrowRight, Award, BookOpen, Clock3, Coins, GraduationCap, Layers, List } from 'lucide-react'
import Link from 'next/link'
import { useMemo, useState } from 'react'

import { CourseFormModal } from '@/components/admin/courses/course-form-modal'
import { Notice } from '@/components/shared/notice'
import { PageHeader } from '@/components/shared/page-header'
import { SearchInput } from '@/components/shared/search-input'
import type { CourseFormOptions } from '@/lib/admin/courses'
import {
  EMPTY_PROGRAM_FILTERS,
  filterCurriculumPrograms,
  type CurriculumProgramSummary,
  type ProgramFilters,
} from '@/lib/admin/curriculum-shared'

const STATUS_LABEL: Record<CurriculumProgramSummary['status'], string> = {
  active: 'Active',
  inactive: 'Inactive',
  archived: 'Archived',
}

export function ProgramIcon({ type }: { type: string }) {
  if (type === 'bachelor') return <GraduationCap aria-hidden />
  if (type === 'short_course') return <Clock3 aria-hidden />
  return <Award aria-hidden />
}

export function programDurationLabel(program: Pick<CurriculumProgramSummary, 'semesterCount' | 'duration'>): string {
  if (program.semesterCount) return `${program.semesterCount} Semester${program.semesterCount === 1 ? '' : 's'}`
  return program.duration || '—'
}

function formatNumber(n: number): string {
  return Number.isInteger(n) ? String(n) : n.toFixed(1)
}

export function CoursesProgramsLanding({
  programs,
  totals,
  faculties,
  departments,
  options,
  loadError,
}: {
  programs: CurriculumProgramSummary[]
  totals: { programs: number; courses: number; credits: number }
  faculties: Array<{ id: string; name: string }>
  departments: Array<{ id: string; name: string; facultyId: string }>
  options: CourseFormOptions
  loadError?: string | null
}) {
  const [filters, setFilters] = useState<ProgramFilters>(EMPTY_PROGRAM_FILTERS)
  const [showCreate, setShowCreate] = useState(false)
  const [notice, setNotice] = useState<string | null>(null)

  const visibleDepartments = useMemo(
    () => (filters.facultyId ? departments.filter((d) => d.facultyId === filters.facultyId) : departments),
    [departments, filters.facultyId],
  )
  const filtered = useMemo(() => filterCurriculumPrograms(programs, filters), [programs, filters])
  const levels = useMemo(
    () => [...new Map(programs.map((p) => [p.programType, p.programTypeLabel])).entries()],
    [programs],
  )
  const hasFilters = Object.values(filters).some(Boolean)

  function set<K extends keyof ProgramFilters>(key: K, value: ProgramFilters[K]) {
    setFilters((current) => ({
      ...current,
      [key]: value,
      ...(key === 'facultyId' ? { departmentId: '' } : {}),
    }))
  }

  const stats = [
    { label: 'Programs', value: totals.programs, icon: <Layers aria-hidden /> },
    { label: 'Total Courses', value: totals.courses, icon: <BookOpen aria-hidden /> },
    { label: 'Total Credits', value: totals.credits, icon: <Coins aria-hidden /> },
  ]

  return (
    <section className="dashboard-content courses-management-page curriculum-landing">
      <PageHeader
        className="admin-page-header"
        eyebrow="Course administration"
        title="Courses"
        description="Manage curricula and course assignments across academic programs."
      >
        <Link className="outline-button" href="/admin/courses/all">
          <List aria-hidden /> All courses
        </Link>
        <button
          className="button"
          type="button"
          onClick={() => {
            setShowCreate(true)
            setNotice(null)
          }}
        >
          + Add Course
        </button>
      </PageHeader>

      {loadError ? <Notice tone="error">{loadError}</Notice> : null}
      {notice ? <Notice tone="success">{notice}</Notice> : null}

      <div className="curriculum-stats">
        {stats.map((stat) => (
          <div className="curriculum-stat" key={stat.label}>
            <span className="curriculum-stat-icon">{stat.icon}</span>
            <div>
              <span>{stat.label}</span>
              <strong>{formatNumber(stat.value)}</strong>
            </div>
          </div>
        ))}
      </div>

      <div className="admin-student-filters curriculum-filters">
        <SearchInput
          value={filters.query}
          onChange={(value) => set('query', value)}
          placeholder="Search programs (name, code, faculty…)"
          label="Search programs"
        />
        <select value={filters.facultyId} onChange={(e) => set('facultyId', e.target.value)} aria-label="Filter by faculty">
          <option value="">All Faculties</option>
          {faculties.map((f) => (
            <option key={f.id} value={f.id}>
              {f.name}
            </option>
          ))}
        </select>
        <select
          value={filters.departmentId}
          onChange={(e) => set('departmentId', e.target.value)}
          aria-label="Filter by department"
        >
          <option value="">All Departments</option>
          {visibleDepartments.map((d) => (
            <option key={d.id} value={d.id}>
              {d.name}
            </option>
          ))}
        </select>
        <select
          value={filters.programType}
          onChange={(e) => set('programType', e.target.value)}
          aria-label="Filter by program level"
        >
          <option value="">All Program Levels</option>
          {levels.map(([value, label]) => (
            <option key={value} value={value}>
              {label}
            </option>
          ))}
        </select>
        <select value={filters.status} onChange={(e) => set('status', e.target.value)} aria-label="Filter by status">
          <option value="">All Status</option>
          <option value="active">Active</option>
          <option value="inactive">Inactive</option>
          <option value="archived">Archived</option>
        </select>
        <button
          className="outline-button"
          type="button"
          disabled={!hasFilters}
          onClick={() => setFilters(EMPTY_PROGRAM_FILTERS)}
        >
          Clear Filters
        </button>
      </div>

      <div className="curriculum-section-heading">
        <h2>Academic Programs</h2>
        <p>Select an academic program to view and manage its curriculum, semesters and courses.</p>
      </div>

      {filtered.length ? (
        <div className="curriculum-program-list">
          {filtered.map((program) => {
            const href = `/admin/courses/programs/${encodeURIComponent(program.code)}`
            return (
              <article className="curriculum-program-card" key={program.id}>
                <div className="curriculum-program-main">
                  <span className={`curriculum-program-icon type-${program.programType}`}>
                    <ProgramIcon type={program.programType} />
                  </span>
                  <div>
                    <h3>
                      <Link href={href}>{program.name}</Link>
                    </h3>
                    <span className="curriculum-program-code">Code: {program.code}</span>
                    <span className={`curriculum-level-badge type-${program.programType}`}>
                      {program.programTypeLabel}
                    </span>
                  </div>
                </div>
                <dl className="curriculum-program-facts">
                  <div>
                    <dt>Faculty</dt>
                    <dd className="is-strong">{program.facultyName || '—'}</dd>
                  </div>
                  <div>
                    <dt>Department</dt>
                    <dd className="is-strong">{program.departmentName || '—'}</dd>
                  </div>
                  <div>
                    <dt>Duration</dt>
                    <dd>{programDurationLabel(program)}</dd>
                  </div>
                  <div>
                    <dt>Courses</dt>
                    <dd className="is-number">{program.courseCount}</dd>
                  </div>
                  <div>
                    <dt>Credits</dt>
                    <dd className="is-number">{formatNumber(program.totalCredits)}</dd>
                  </div>
                  <div>
                    <dt>Status</dt>
                    <dd>
                      <span className={`curriculum-status status-${program.status}`}>{STATUS_LABEL[program.status]}</span>
                    </dd>
                  </div>
                </dl>
                <Link className="outline-button curriculum-view-link" href={href}>
                  View Curriculum <ArrowRight aria-hidden />
                </Link>
              </article>
            )
          })}
        </div>
      ) : !loadError ? (
        <div className="managed-student-empty">
          <Layers />
          <h2>{programs.length === 0 ? 'No academic programs yet' : 'No programs match your filters.'}</h2>
          <p>
            {programs.length === 0
              ? 'Create a program under Academic Management → Programs, then build its curriculum here.'
              : 'Try clearing filters or adjusting your search.'}
          </p>
          {programs.length === 0 ? (
            <Link className="button" href="/admin/academics/programs">
              Go to Programs
            </Link>
          ) : (
            <button className="button" type="button" onClick={() => setFilters(EMPTY_PROGRAM_FILTERS)}>
              Clear Filters
            </button>
          )}
        </div>
      ) : null}

      {showCreate ? (
        <CourseFormModal
          options={options}
          onClose={() => setShowCreate(false)}
          onSaved={(result) => {
            setShowCreate(false)
            setNotice(result.message)
          }}
        />
      ) : null}
    </section>
  )
}
