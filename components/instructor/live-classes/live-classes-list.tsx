'use client'

import { ArrowRight, CalendarDays, Check, ChevronLeft, ChevronRight, Clock3, Link2, Users, Video } from 'lucide-react'
import Link from 'next/link'
import { useState } from 'react'

import { NavButton } from '@/components/shared/nav-button'
import { PageHeader } from '@/components/shared/page-header'
import { SearchInput } from '@/components/shared/search-input'
import { StatGrid } from '@/components/shared/stat-grid'
import { resolveCourseName } from '@/data/resolve'
import { liveClasses } from '@/data/schedule'

const nextClass = liveClasses[0]

export function InstructorLiveClasses() {
  const [query, setQuery] = useState('')
  const [status, setStatus] = useState('All')
  const [course, setCourse] = useState('All courses')
  const [date, setDate] = useState('All dates')
  const filtered = liveClasses.filter(
    (item) =>
      (status === 'All' || item.status === status) &&
      (course === 'All courses' || resolveCourseName(item.courseCode) === course) &&
      (date === 'All dates' || item.date === date) &&
      `${item.title} ${resolveCourseName(item.courseCode)}`.toLowerCase().includes(query.toLowerCase()),
  )
  return (
    <>
      <section className="dashboard-content live-classes-page">
        <PageHeader
          className="live-header"
          eyebrow="Teaching schedule"
          title="Live Classes"
          description="Schedule and manage your live classes."
        >
          <Link className="button" href={`/instructor/live-classes/${liveClasses[0].id}`}>
            + Schedule Live Class
          </Link>
        </PageHeader>
        <StatGrid
          className="live-stats"
          items={[
            { label: 'Upcoming Classes', value: '3' },
            { label: 'Classes This Week', value: '3' },
            { label: 'Completed Classes', value: '8' },
            { label: 'Total Students', value: '197' },
          ]}
        />
        <div className="live-filters">
          <SearchInput value={query} onChange={setQuery} placeholder="Search live classes" label="Search live classes" />
          <select value={course} onChange={(event) => setCourse(event.target.value)} aria-label="Filter by course">
            <option>All courses</option>
            {[...new Set(liveClasses.map((item) => resolveCourseName(item.courseCode)))].map((item) => (
              <option key={item}>{item}</option>
            ))}
          </select>
          <select value={status} onChange={(event) => setStatus(event.target.value)} aria-label="Filter by status">
            <option>All</option>
            <option>Upcoming</option>
            <option>Live</option>
            <option>Completed</option>
            <option>Cancelled</option>
          </select>
          <select value={date} onChange={(event) => setDate(event.target.value)} aria-label="Filter by date">
            <option>All dates</option>
            {[...new Set(liveClasses.map((item) => item.date))].map((item) => (
              <option key={item}>{item}</option>
            ))}
          </select>
        </div>
        <div className="live-layout">
          <div className="live-primary">
            <section className="live-panel">
              <div className="section-heading">
                <div>
                  <div className="eyebrow">Your schedule</div>
                  <h2>Upcoming Classes</h2>
                </div>
                <span className="results-count">{filtered.filter((item) => item.status === 'Upcoming').length} upcoming</span>
              </div>
              <div className="live-class-list">
                {filtered
                  .filter((item) => item.status === 'Upcoming')
                  .map((item) => (
                    <article className="live-class-card" key={item.id}>
                      <div className="live-date-block">
                        <CalendarDays />
                        <strong>{item.date.split(' ')[0]}</strong>
                        <span>{item.date.split(' ').slice(1).join(' ')}</span>
                      </div>
                      <div className="live-class-copy">
                        <div className="live-class-top">
                          <div>
                            <h3>{item.title}</h3>
                            <span>{resolveCourseName(item.courseCode)}</span>
                          </div>
                          <span className="live-status upcoming">{item.status}</span>
                        </div>
                        <div className="live-class-meta">
                          <span>
                            <Clock3 /> {item.time}
                          </span>
                          <span>
                            <Clock3 /> 60 minutes
                          </span>
                          <span>
                            <Users /> {item.students} Students
                          </span>
                        </div>
                        <div className="live-class-actions">
                          <NavButton className="outline-button" href={`/instructor/live-classes/${item.id}`}>
                            View Class <ArrowRight />
                          </NavButton>
                          <Link className="button" href={`/instructor/live-classes/${item.id}`}>
                            Join Class <Video />
                          </Link>
                        </div>
                      </div>
                    </article>
                  ))}
              </div>
              {filtered.filter((item) => item.status === 'Upcoming').length === 0 && (
                <div className="live-empty">
                  <CalendarDays />
                  <h2>No upcoming classes</h2>
                  <p>Schedule your next live class to get started.</p>
                  <Link className="button" href={`/instructor/live-classes/${liveClasses[0].id}`}>
                    + Schedule Live Class
                  </Link>
                </div>
              )}
            </section>
            <section className="live-panel">
              <div className="section-heading">
                <div>
                  <div className="eyebrow">Class history</div>
                  <h2>Completed Classes</h2>
                </div>
                <span className="results-count">{liveClasses.filter((item) => item.status === 'Completed').length} completed</span>
              </div>
              {liveClasses
                .filter((item) => item.status === 'Completed')
                .map((item) => (
                  <div className="completed-class-row" key={item.id}>
                    <span className="completed-icon">
                      <Check />
                    </span>
                    <div>
                      <strong>{item.title}</strong>
                      <span>
                        {resolveCourseName(item.courseCode)} · {item.date} · {item.students} students
                      </span>
                    </div>
                    <span className="live-status completed">Completed</span>
                    <Link className="text-link" href={`/instructor/live-classes/${item.id}`}>
                      View <ArrowRight />
                    </Link>
                  </div>
                ))}
            </section>
          </div>
          <aside className="live-secondary">
            <section className="live-panel schedule-panel">
              <div className="section-heading">
                <div>
                  <div className="eyebrow">Calendar overview</div>
                  <h2>Schedule</h2>
                </div>
                <CalendarDays />
              </div>
              <div className="schedule-month">
                <button aria-label="Previous month">
                  <ChevronLeft />
                </button>
                <strong>September 2026</strong>
                <button aria-label="Next month">
                  <ChevronRight />
                </button>
              </div>
              <div className="schedule-weekdays">
                {['S', 'M', 'T', 'W', 'T', 'F', 'S'].map((day, index) => (
                  <span key={`${day}-${index}`}>{day}</span>
                ))}
              </div>
              <div className="schedule-days">
                {Array.from({ length: 30 }, (_, index) => (
                  <button key={index} className={[1, 2, 5, 9, 12, 16, 18, 22, 24, 29].includes(index + 1) ? 'has-class' : ''}>
                    {index + 1}
                  </button>
                ))}
              </div>
              <div className="schedule-legend">
                <span>
                  <i className="dot orange" /> Live class
                </span>
                <span>
                  <i className="dot navy" /> Today
                </span>
              </div>
            </section>
            <section className="live-panel next-class-panel">
              <div className="eyebrow">Next class</div>
              <h2>{nextClass.title}</h2>
              <p>{resolveCourseName(nextClass.courseCode)} · Today at 10:00 AM</p>
              <div className="meet-preview">
                <Link2 /> {nextClass.meet.replace('https://', '')}
              </div>
              <Link className="button" href={`/instructor/live-classes/${nextClass.id}`}>
                View Class <ArrowRight />
              </Link>
            </section>
          </aside>
        </div>
      </section>
    </>
  )
}
