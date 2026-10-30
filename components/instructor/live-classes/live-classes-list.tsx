'use client'

import {
  ArrowRight,
  CalendarDays,
  Check,
  ChevronLeft,
  ChevronRight,
  Clock3,
  Link2,
  Users,
  Video,
} from 'lucide-react'
import Link from 'next/link'
import { useMemo, useState } from 'react'

import { LiveClassFormModal } from '@/components/instructor/live-classes/live-class-form-modal'
import { NavButton } from '@/components/shared/nav-button'
import { Notice } from '@/components/shared/notice'
import { PageHeader } from '@/components/shared/page-header'
import { SearchInput } from '@/components/shared/search-input'
import { StatGrid } from '@/components/shared/stat-grid'
import {
  eatTodayLocalDate,
  formatMonthYearLabel,
  parseCalendarDateLocal,
} from '@/lib/timezone/somalia'
import type {
  LiveClassListItem,
  LiveClassOfferingOption,
} from '@/types/live-class-live'

export function InstructorLiveClassesShell({
  children,
}: {
  children: React.ReactNode
}) {
  return <section className="dashboard-content live-classes-page">{children}</section>
}

export function InstructorLiveClassesBody({
  items,
  offerings,
  loadError,
}: {
  items: LiveClassListItem[]
  offerings: LiveClassOfferingOption[]
  loadError?: string | null
}) {
  const [query, setQuery] = useState('')
  const [status, setStatus] = useState('All')
  const [course, setCourse] = useState('All courses')
  const [createOpen, setCreateOpen] = useState(false)
  const [month, setMonth] = useState(() => {
    const now = eatTodayLocalDate()
    return new Date(now.getFullYear(), now.getMonth(), 1)
  })

  const courses = useMemo(
    () => [...new Set(items.map((item) => item.courseName))].sort(),
    [items],
  )

  const filtered = items.filter(
    (item) =>
      (status === 'All' || item.statusLabel === status) &&
      (course === 'All courses' || item.courseName === course) &&
      `${item.title} ${item.courseName} ${item.courseCode}`
        .toLowerCase()
        .includes(query.toLowerCase()),
  )

  const upcoming = filtered.filter((item) => item.status === 'scheduled' || item.status === 'live')
  const completed = filtered.filter((item) => item.status === 'completed')
  const nextClass =
    items
      .filter((item) => item.status === 'scheduled' || item.status === 'live')
      .sort(
        (a, b) =>
          a.scheduledDate.localeCompare(b.scheduledDate) ||
          a.startTime.localeCompare(b.startTime),
      )[0] ?? null

  const thisWeekCount = useMemo(() => {
    const todayEat = eatTodayLocalDate()
    const start = new Date(todayEat)
    start.setDate(todayEat.getDate() - todayEat.getDay())
    const end = new Date(start)
    end.setDate(start.getDate() + 7)
    return items.filter((item) => {
      const d = parseCalendarDateLocal(item.scheduledDate)
      return d != null && d >= start && d < end
    }).length
  }, [items])

  const monthDays = new Date(month.getFullYear(), month.getMonth() + 1, 0).getDate()
  const classDays = useMemo(() => {
    const set = new Set<number>()
    for (const item of items) {
      const d = parseCalendarDateLocal(item.scheduledDate)
      if (
        d &&
        d.getFullYear() === month.getFullYear() &&
        d.getMonth() === month.getMonth() &&
        (item.status === 'scheduled' || item.status === 'live' || item.status === 'completed')
      ) {
        set.add(d.getDate())
      }
    }
    return set
  }, [items, month])

  const monthLabel = formatMonthYearLabel(month)
  const today = eatTodayLocalDate()

  return (
    <>
      <PageHeader
        className="live-header"
        eyebrow="Teaching schedule"
        title="Live Classes"
        description="Schedule and manage your live classes."
      >
        <button type="button" className="button" onClick={() => setCreateOpen(true)}>
          + Schedule Live Class
        </button>
      </PageHeader>

      {loadError ? <Notice tone="error">{loadError}</Notice> : null}

      <StatGrid
        className="live-stats"
        items={[
          {
            label: 'Upcoming Classes',
            value: String(
              items.filter((i) => i.status === 'scheduled' || i.status === 'live').length,
            ),
          },
          { label: 'Classes This Week', value: String(thisWeekCount) },
          {
            label: 'Completed Classes',
            value: String(items.filter((i) => i.status === 'completed').length),
          },
          {
            label: 'Total Students',
            value: String(
              items.reduce((sum, item) => sum + item.studentCount, 0),
            ),
          },
        ]}
      />

      <div className="live-filters">
        <SearchInput
          value={query}
          onChange={setQuery}
          placeholder="Search live classes"
          label="Search live classes"
        />
        <select
          value={course}
          onChange={(event) => setCourse(event.target.value)}
          aria-label="Filter by course"
        >
          <option>All courses</option>
          {courses.map((item) => (
            <option key={item}>{item}</option>
          ))}
        </select>
        <select
          value={status}
          onChange={(event) => setStatus(event.target.value)}
          aria-label="Filter by status"
        >
          <option>All</option>
          <option>Upcoming</option>
          <option>Live</option>
          <option>Completed</option>
          <option>Cancelled</option>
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
              <span className="results-count">{upcoming.length} upcoming</span>
            </div>
            <div className="live-class-list">
              {upcoming.map((item) => (
                <article className="live-class-card" key={item.id}>
                  <div className="live-date-block">
                    <CalendarDays />
                    <strong>{item.scheduledDateLabel.split(' ')[0]}</strong>
                    <span>{item.scheduledDateLabel.split(' ').slice(1).join(' ')}</span>
                  </div>
                  <div className="live-class-copy">
                    <div className="live-class-top">
                      <div>
                        <h3>{item.title}</h3>
                        <span>
                          {item.courseCode} — {item.courseName}
                        </span>
                      </div>
                      <span
                        className={`live-status ${
                          item.status === 'live' ? 'live' : 'upcoming'
                        }`}
                      >
                        {item.statusLabel}
                      </span>
                    </div>
                    <div className="live-class-meta">
                      <span>
                        <Clock3 /> {item.timeLabel}
                      </span>
                      {item.durationMinutes != null ? (
                        <span>
                          <Clock3 /> {item.durationMinutes} minutes
                        </span>
                      ) : null}
                      <span>
                        <Users /> {item.studentCount} Students
                      </span>
                    </div>
                    <div className="live-class-actions">
                      <NavButton
                        className="outline-button"
                        href={`/instructor/live-classes/${item.id}`}
                      >
                        View Class <ArrowRight />
                      </NavButton>
                      {item.meetUrl ? (
                        <a
                          className="button"
                          href={item.meetUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                        >
                          Join Class <Video />
                        </a>
                      ) : (
                        <Link className="button" href={`/instructor/live-classes/${item.id}`}>
                          Open Class <Video />
                        </Link>
                      )}
                    </div>
                  </div>
                </article>
              ))}
            </div>
            {upcoming.length === 0 ? (
              <div className="live-empty">
                <CalendarDays />
                <h2>No upcoming classes</h2>
                <p>Schedule your next live class to get started.</p>
                <button type="button" className="button" onClick={() => setCreateOpen(true)}>
                  + Schedule Live Class
                </button>
              </div>
            ) : null}
          </section>

          <section className="live-panel">
            <div className="section-heading">
              <div>
                <div className="eyebrow">Class history</div>
                <h2>Completed Classes</h2>
              </div>
              <span className="results-count">{completed.length} completed</span>
            </div>
            {completed.length === 0 ? (
              <p className="modal-muted">No completed classes yet.</p>
            ) : (
              completed.map((item) => (
                <div className="completed-class-row" key={item.id}>
                  <span className="completed-icon">
                    <Check />
                  </span>
                  <div>
                    <strong>{item.title}</strong>
                    <span>
                      {item.courseCode} — {item.courseName} · {item.scheduledDateLabel} ·{' '}
                      {item.studentCount} students
                    </span>
                  </div>
                  <span className="live-status completed">Completed</span>
                  <Link className="text-link" href={`/instructor/live-classes/${item.id}`}>
                    View <ArrowRight />
                  </Link>
                </div>
              ))
            )}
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
              <button
                type="button"
                aria-label="Previous month"
                onClick={() =>
                  setMonth((m) => new Date(m.getFullYear(), m.getMonth() - 1, 1))
                }
              >
                <ChevronLeft />
              </button>
              <strong>{monthLabel}</strong>
              <button
                type="button"
                aria-label="Next month"
                onClick={() =>
                  setMonth((m) => new Date(m.getFullYear(), m.getMonth() + 1, 1))
                }
              >
                <ChevronRight />
              </button>
            </div>
            <div className="schedule-weekdays">
              {['S', 'M', 'T', 'W', 'T', 'F', 'S'].map((day, index) => (
                <span key={`${day}-${index}`}>{day}</span>
              ))}
            </div>
            <div className="schedule-days">
              {Array.from({ length: monthDays }, (_, index) => {
                const day = index + 1
                const isToday =
                  today.getFullYear() === month.getFullYear() &&
                  today.getMonth() === month.getMonth() &&
                  today.getDate() === day
                return (
                  <button
                    type="button"
                    key={day}
                    className={[
                      classDays.has(day) ? 'has-class' : '',
                      isToday ? 'is-today' : '',
                    ]
                      .filter(Boolean)
                      .join(' ')}
                  >
                    {day}
                  </button>
                )
              })}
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
            {nextClass ? (
              <>
                <h2>{nextClass.title}</h2>
                <p>
                  {nextClass.courseCode} — {nextClass.courseName} · {nextClass.scheduledDateLabel} ·{' '}
                  {nextClass.timeLabel}
                </p>
                {nextClass.meetUrl ? (
                  <div className="meet-preview">
                    <Link2 /> {nextClass.meetUrl.replace(/^https?:\/\//, '')}
                  </div>
                ) : null}
                <Link className="button" href={`/instructor/live-classes/${nextClass.id}`}>
                  View Class <ArrowRight />
                </Link>
              </>
            ) : (
              <p className="modal-muted">No upcoming class scheduled.</p>
            )}
          </section>
        </aside>
      </div>

      {createOpen ? (
        <LiveClassFormModal
          mode="create"
          offerings={offerings}
          onClose={() => setCreateOpen(false)}
        />
      ) : null}
    </>
  )
}
