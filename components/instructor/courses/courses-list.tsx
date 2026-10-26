'use client'

import { ArrowRight, ArrowUpDown, BookOpen, ClipboardCheck, Users } from 'lucide-react'
import Link from 'next/link'
import {
  createContext,
  useContext,
  useMemo,
  useState,
  type ReactNode,
} from 'react'

import { FilterTabs } from '@/components/shared/filter-tabs'
import { Notice } from '@/components/shared/notice'
import { PageHeader } from '@/components/shared/page-header'
import { SearchInput } from '@/components/shared/search-input'
import { Skeleton, StatValueSkeleton } from '@/components/shared/skeleton'
import { InstructorManagedCourseCardsSkeleton } from '@/components/shared/skeletons'
import { StatGrid } from '@/components/shared/stat-grid'
import { StatusBadge } from '@/components/shared/status-badge'
import type { TeachingCourse } from '@/types'

const FILTERS = ['All', 'Active', 'Draft', 'Completed'] as const

type CoursesUiState = {
  filter: (typeof FILTERS)[number]
  query: string
  sort: string
  setFilter: (value: (typeof FILTERS)[number]) => void
  setQuery: (value: string) => void
  setSort: (value: string) => void
}

const CoursesUiContext = createContext<CoursesUiState | null>(null)

function useCoursesUi() {
  const ctx = useContext(CoursesUiContext)
  if (!ctx) {
    throw new Error('Courses UI controls must be used within InstructorCoursesShell')
  }
  return ctx
}

function CourseFilterTabs() {
  const { filter, setFilter } = useCoursesUi()
  return (
    <FilterTabs
      className="course-filters"
      label="Course status filters"
      options={FILTERS}
      value={filter}
      onChange={setFilter}
    />
  )
}

/** Static chrome — header, search, sort. Stays visible while course data streams. */
export function InstructorCoursesShell({ children }: { children: ReactNode }) {
  const [filter, setFilter] = useState<(typeof FILTERS)[number]>('All')
  const [query, setQuery] = useState('')
  const [sort, setSort] = useState('name')

  return (
    <CoursesUiContext.Provider value={{ filter, query, sort, setFilter, setQuery, setSort }}>
      <section className="dashboard-content instructor-content courses-page">
        <PageHeader
          className="courses-page-header"
          eyebrow="Teaching activity"
          title="My Courses"
          description="Manage your assigned courses, learning content, and student activity."
        >
          <div className="course-header-actions">
            <SearchInput
              value={query}
              onChange={setQuery}
              placeholder="Search courses"
              label="Search courses"
            />
            <label className="sort-control">
              <ArrowUpDown />
              <span>Sort by</span>
              <select
                value={sort}
                onChange={(event) => setSort(event.target.value)}
                aria-label="Sort courses"
              >
                <option value="name">Course name</option>
                <option value="students">Students</option>
              </select>
            </label>
          </div>
        </PageHeader>
        {children}
      </section>
    </CoursesUiContext.Provider>
  )
}

/** Stats + toolbar + card grid placeholders (labels/filters stay real). */
export function InstructorCoursesBodySkeleton() {
  return (
    <>
      <StatGrid
        className="course-stats"
        items={[
          { label: 'Total courses', value: <StatValueSkeleton /> },
          { label: 'Active courses', value: <StatValueSkeleton /> },
          { label: 'Total students', value: <StatValueSkeleton /> },
          { label: 'Total lessons', value: <StatValueSkeleton /> },
        ]}
      />
      <div className="course-toolbar">
        <CourseFilterTabs />
        <Skeleton className="ppc-skeleton-line ppc-skeleton-line-sm" />
      </div>
      <InstructorManagedCourseCardsSkeleton count={4} />
    </>
  )
}

/** Live stats, filters count, and course cards after offerings load. */
export function InstructorCoursesBody({
  courses,
  loadError,
}: {
  courses: TeachingCourse[]
  loadError?: string | null
}) {
  const { filter, query, sort } = useCoursesUi()

  const filtered = useMemo(() => {
    return courses
      .filter(
        (course) =>
          (filter === 'All' || course.status === filter) &&
          `${course.name} ${course.code} ${course.programId} ${course.programName ?? ''}`
            .toLowerCase()
            .includes(query.toLowerCase()),
      )
      .sort((a, b) =>
        sort === 'students' ? b.students - a.students : a.name.localeCompare(b.name),
      )
  }, [courses, filter, query, sort])

  return (
    <>
      {loadError ? <Notice tone="error">{loadError}</Notice> : null}

      {!loadError ? (
        <StatGrid
          className="course-stats"
          items={[
            { label: 'Total courses', value: courses.length },
            {
              label: 'Active courses',
              value: courses.filter((course) => course.status === 'Active').length,
            },
            {
              label: 'Total students',
              value: courses.reduce((sum, course) => sum + course.students, 0),
            },
            {
              label: 'Total lessons',
              value: courses.reduce((sum, course) => sum + course.lessons, 0),
            },
          ]}
        />
      ) : null}

      {!loadError ? (
        <>
          <div className="course-toolbar">
            <CourseFilterTabs />
            <span className="results-count">
              {filtered.length} course{filtered.length === 1 ? '' : 's'}
            </span>
          </div>
          {filtered.length ? (
            <div className="managed-course-grid">
              {filtered.map((course) => (
                <article className="managed-course-card" key={course.id}>
                  <div className={`managed-course-band ${course.accent}`}>
                    <span>{course.code}</span>
                    <StatusBadge variant="course-status" status={course.status} />
                  </div>
                  <div className="managed-course-body">
                    <div className="managed-course-top">
                      <div>
                        <h2>{course.name}</h2>
                        <p>
                          {course.programName || course.programId || 'Program'} · {course.placement}
                        </p>
                      </div>
                    </div>
                    <div className="managed-course-meta">
                      <span>
                        <Users /> {course.students} students
                      </span>
                      <span>
                        <BookOpen /> {course.lessons} lessons
                      </span>
                      <span>
                        <ClipboardCheck /> {course.assignments} assignments
                      </span>
                    </div>
                    <div className="managed-course-footer">
                      <span>Updated {course.updated}</span>
                      <Link
                        className="button manage-course-button"
                        href={`/instructor/courses/${course.code}`}
                      >
                        Manage content <ArrowRight />
                      </Link>
                    </div>
                  </div>
                </article>
              ))}
            </div>
          ) : (
            <div className="courses-empty">
              <BookOpen />
              <h2>No assigned courses</h2>
              <p>
                {courses.length
                  ? 'No courses match your current filters.'
                  : 'When an admin assigns you to a course offering, it will appear here.'}
              </p>
            </div>
          )}
        </>
      ) : null}
    </>
  )
}
