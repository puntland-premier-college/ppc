'use client'

import { ArrowRight, ArrowUpDown, BookOpen, ClipboardCheck, Filter, MoreHorizontal, Users } from 'lucide-react'
import Link from 'next/link'
import { useState } from 'react'

import { FilterTabs } from '@/components/shared/filter-tabs'
import { PageHeader } from '@/components/shared/page-header'
import { SearchInput } from '@/components/shared/search-input'
import { StatGrid } from '@/components/shared/stat-grid'
import { StatusBadge } from '@/components/shared/status-badge'
import { teachingCourses } from '@/data/courses'
import { resolveProgramName } from '@/data/resolve'

export function InstructorCourses() {
  const [filter, setFilter] = useState('All')
  const [query, setQuery] = useState('')
  const [sort, setSort] = useState('name')
  const courses = teachingCourses
  const filtered = courses
    .filter(
      (course) =>
        (filter === 'All' || course.status === filter) && `${course.name} ${course.code}`.toLowerCase().includes(query.toLowerCase()),
    )
    .sort((a, b) => (sort === 'students' ? b.students - a.students : a.name.localeCompare(b.name)))
  return (
    <>
      <section className="dashboard-content instructor-content courses-page">
        <PageHeader
          className="courses-page-header"
          eyebrow="Teaching activity"
          title="My Courses"
          description="Manage your courses, learning content, and student activity."
        >
          <div className="course-header-actions">
            <SearchInput value={query} onChange={setQuery} placeholder="Search courses" label="Search courses" />
            <button className="outline-button">
              <Filter /> Filter
            </button>
            <label className="sort-control">
              <ArrowUpDown />
              <span>Sort by</span>
              <select value={sort} onChange={(event) => setSort(event.target.value)} aria-label="Sort courses">
                <option value="name">Course name</option>
                <option value="students">Students</option>
              </select>
            </label>
          </div>
        </PageHeader>
        <StatGrid
          className="course-stats"
          items={[
            { label: 'Total courses', value: courses.length },
            { label: 'Active courses', value: courses.filter((course) => course.status === 'Active').length },
            { label: 'Total students', value: courses.reduce((sum, course) => sum + course.students, 0) },
            { label: 'Total lessons', value: courses.reduce((sum, course) => sum + course.lessons, 0) },
          ]}
        />
        <div className="course-toolbar">
          <FilterTabs
            className="course-filters"
            label="Course status filters"
            options={['All', 'Active', 'Draft', 'Completed']}
            value={filter}
            onChange={setFilter}
          />
          <span className="results-count">
            {filtered.length} course{filtered.length === 1 ? '' : 's'}
          </span>
        </div>
        {filtered.length ? (
          <div className="managed-course-grid">
            {filtered.map((course) => (
              <article className="managed-course-card" key={course.code}>
                <div className={`managed-course-band ${course.accent}`}>
                  <span>{course.code}</span>
                  <StatusBadge variant="course-status" status={course.status} />
                </div>
                <div className="managed-course-body">
                  <div className="managed-course-top">
                    <div>
                      <div className="eyebrow">{resolveProgramName(course.programId)}</div>
                      <h2>{course.name}</h2>
                      <p>{course.placement}</p>
                    </div>
                    <button className="more-button" aria-label={`More options for ${course.name}`}>
                      <MoreHorizontal />
                    </button>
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
                  <div className="managed-progress-label">
                    <span>Content completion</span>
                    <strong>{course.completion}%</strong>
                  </div>
                  <div className="progress">
                    <span style={{ width: `${course.completion}%` }} />
                  </div>
                  <div className="managed-course-footer">
                    <span>Last updated {course.updated}</span>
                    <Link className="button manage-course-button" href={`/instructor/courses/${course.code}`}>
                      Manage Course <ArrowRight />
                    </Link>
                  </div>
                </div>
              </article>
            ))}
          </div>
        ) : (
          <div className="courses-empty">
            <BookOpen />
            <h2>No courses assigned yet</h2>
            <p>Courses assigned to you will appear here.</p>
          </div>
        )}
      </section>
    </>
  )
}
