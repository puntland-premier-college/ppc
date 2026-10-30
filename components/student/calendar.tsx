'use client'

import { ChevronLeft, ChevronRight } from 'lucide-react'
import Link from 'next/link'
import { useMemo, useState } from 'react'

import { FilterTabs } from '@/components/shared/filter-tabs'
import { Notice } from '@/components/shared/notice'
import { PageHeader } from '@/components/shared/page-header'
import { formatMonthYear } from '@/lib/format'
import {
  eatTodayLocalDate,
  parseCalendarDateLocal,
} from '@/lib/timezone/somalia'
import type { StudentScheduleEvent } from '@/types/live-class-live'

function parseIsoDate(value: string) {
  return parseCalendarDateLocal(value)
}

function matchesFilter(event: StudentScheduleEvent, filter: string) {
  if (filter === 'All') return true
  if (filter === 'Live Classes') return event.type === 'Live Class'
  if (filter === 'Assignments') return event.type === 'Assignment'
  if (filter === 'Exams') return false
  return true
}

export function StudentCalendarShell({ children }: { children: React.ReactNode }) {
  return <section className="dashboard-content calendar-page">{children}</section>
}

export function StudentCalendarBody({
  events,
  loadError,
}: {
  events: StudentScheduleEvent[]
  loadError?: string | null
}) {
  const today = useMemo(() => eatTodayLocalDate(), [])
  const [month, setMonth] = useState(() => {
    const now = eatTodayLocalDate()
    return new Date(now.getFullYear(), now.getMonth(), 1)
  })
  const [filter, setFilter] = useState('All')
  const [timing, setTiming] = useState<'Upcoming' | 'Past' | 'All'>(() => {
    const hasUpcoming = events.some((event) => {
      const date = parseIsoDate(event.date)
      return date != null && date >= today
    })
    return hasUpcoming ? 'Upcoming' : 'Past'
  })

  const firstDay = new Date(month.getFullYear(), month.getMonth(), 1).getDay()
  const daysInMonth = new Date(month.getFullYear(), month.getMonth() + 1, 0).getDate()
  const cells = Array.from({ length: firstDay + daysInMonth }, (_, index) =>
    index < firstDay ? null : index - firstDay + 1,
  )

  const enriched = useMemo(
    () =>
      events
        .map((event) => ({ event, date: parseIsoDate(event.date) }))
        .filter(
          (item): item is { event: StudentScheduleEvent; date: Date } => item.date != null,
        )
        .filter(({ event }) => matchesFilter(event, filter))
        .sort((a, b) => a.date.getTime() - b.date.getTime()),
    [events, filter],
  )

  const filteredEvents = useMemo(() => {
    if (timing === 'All') return enriched
    if (timing === 'Upcoming') return enriched.filter(({ date }) => date >= today)
    return enriched.filter(({ date }) => date < today)
  }, [enriched, timing, today])

  const monthLabel = formatMonthYear(month)
  const eventDays = new Set(
    enriched
      .filter(
        ({ date }) =>
          date.getFullYear() === month.getFullYear() &&
          date.getMonth() === month.getMonth(),
      )
      .map(({ date }) => date.getDate()),
  )

  const goMonth = (offset: number) =>
    setMonth((current) => new Date(current.getFullYear(), current.getMonth() + offset, 1))

  return (
    <>
      <PageHeader
        className="page-title-row calendar-title"
        eyebrow="Plan your progress"
        title="Calendar"
        description="Live classes and assignment due dates for your enrolled courses."
      >
        <button
          type="button"
          className="outline-button today-button"
          onClick={() => setMonth(new Date(today.getFullYear(), today.getMonth(), 1))}
        >
          Today
        </button>
      </PageHeader>

      {loadError ? <Notice tone="error">{loadError}</Notice> : null}

      <div className="calendar-layout">
        <section className="calendar-panel">
          <div className="calendar-toolbar">
            <button
              type="button"
              className="calendar-nav"
              onClick={() => goMonth(-1)}
              aria-label="Previous month"
            >
              <ChevronLeft />
            </button>
            <h2>{monthLabel}</h2>
            <button
              type="button"
              className="calendar-nav"
              onClick={() => goMonth(1)}
              aria-label="Next month"
            >
              <ChevronRight />
            </button>
          </div>
          <div className="calendar-weekdays">
            {['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].map((day) => (
              <span key={day}>{day}</span>
            ))}
          </div>
          <div className="calendar-grid">
            {cells.map((day, index) => {
              const isToday =
                day != null &&
                month.getFullYear() === today.getFullYear() &&
                month.getMonth() === today.getMonth() &&
                day === today.getDate()
              return (
                <div
                  className={`calendar-day ${isToday ? 'today' : ''}`}
                  key={`${monthLabel}-${index}`}
                >
                  {day ? (
                    <>
                      <span>{day}</span>
                      {eventDays.has(day) ? (
                        <i role="img" aria-label={`${day} has events`} />
                      ) : null}
                    </>
                  ) : null}
                </div>
              )
            })}
          </div>
          <div className="calendar-legend">
            <span>
              <i className="legend-blue" /> Live class
            </span>
            <span>
              <i className="legend-orange" /> Assignment
            </span>
          </div>
        </section>

        <section className="upcoming-panel">
          <div className="section-heading">
            <div>
              <div className="eyebrow">Stay on track</div>
              <h2>
                {timing === 'Past'
                  ? 'Past events'
                  : timing === 'All'
                    ? 'All events'
                    : 'Upcoming events'}
              </h2>
            </div>
            <span className="results-count">{filteredEvents.length} events</span>
          </div>

          <FilterTabs
            className="event-filters"
            label="Event timing"
            options={['Upcoming', 'Past', 'All'] as const}
            value={timing}
            onChange={setTiming}
          />
          <FilterTabs
            className="event-filters event-type-filters"
            label="Event type"
            options={['All', 'Live Classes', 'Assignments', 'Exams'] as const}
            value={filter}
            onChange={setFilter}
          />

          <div className="event-list">
            {filteredEvents.length === 0 ? (
              <p className="panel-muted">No events match these filters.</p>
            ) : (
              filteredEvents.map(({ event, date }) => {
                const isPast = date < today
                return (
                  <article
                    className={`event-item ${isPast ? 'event-item-past' : ''}`}
                    key={event.id}
                  >
                    <span className={`event-dot ${event.accent}`} />
                    <div className="event-date">
                      <strong>{date.getDate()}</strong>
                      <span>{formatMonthYear(date).slice(0, 3)}</span>
                    </div>
                    <div className="event-details">
                      <strong>{event.title}</strong>
                      <span>{event.timeLabel}</span>
                      <small>
                        {event.label}
                        {isPast ? ' · Past' : ` · ${event.statusLabel}`}
                      </small>
                    </div>
                    {event.type === 'Live Class' && event.meetUrl && !isPast ? (
                      <a
                        className="outline-button event-action"
                        href={event.meetUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                      >
                        {event.action}
                      </a>
                    ) : event.href ? (
                      <Link className="outline-button event-action" href={event.href}>
                        {event.action}
                      </Link>
                    ) : (
                      <span className="outline-button event-action" aria-disabled>
                        {event.action}
                      </span>
                    )}
                  </article>
                )
              })
            )}
          </div>
        </section>
      </div>
    </>
  )
}
