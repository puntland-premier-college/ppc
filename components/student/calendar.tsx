'use client'

import { ChevronLeft, ChevronRight } from 'lucide-react'
import { useMemo, useState } from 'react'

import { FilterTabs } from '@/components/shared/filter-tabs'
import { PageHeader } from '@/components/shared/page-header'
import { calendarEvents } from '@/data/schedule'
import { formatMonthYear } from '@/lib/format'
import type { CalendarEvent } from '@/types'

const MONTHS = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
]

function parseEventDate(value: string) {
  const [dayText, monthName, yearText] = value.trim().split(/\s+/)
  const day = Number(dayText)
  const monthIndex = MONTHS.findIndex((name) => name === monthName)
  const year = Number(yearText)
  if (!day || monthIndex < 0 || !year) return null
  return new Date(year, monthIndex, day)
}

function startOfDay(date: Date) {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate())
}

function matchesFilter(event: CalendarEvent, filter: string) {
  if (filter === 'All') return true
  if (filter === 'Live Classes') return event.type === 'Live Class'
  if (filter === 'Assignments') return event.type === 'Assignment' || event.type === 'Quiz'
  if (filter === 'Exams') return event.type === 'Exam'
  return true
}

export function StudentCalendar() {
  const today = useMemo(() => startOfDay(new Date()), [])
  const [month, setMonth] = useState(() => {
    const now = startOfDay(new Date())
    return new Date(now.getFullYear(), now.getMonth(), 1)
  })
  const [filter, setFilter] = useState('All')
  const [timing, setTiming] = useState<'Upcoming' | 'Past' | 'All'>(() => {
    const now = startOfDay(new Date())
    const hasUpcoming = calendarEvents.some((event) => {
      const date = parseEventDate(event.date)
      return date != null && date >= now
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
      calendarEvents
        .map((event) => ({ event, date: parseEventDate(event.date) }))
        .filter((item): item is { event: CalendarEvent; date: Date } => item.date != null)
        .filter(({ event }) => matchesFilter(event, filter))
        .sort((a, b) => a.date.getTime() - b.date.getTime()),
    [filter],
  )

  const filteredEvents = useMemo(() => {
    if (timing === 'All') return enriched
    if (timing === 'Upcoming') return enriched.filter(({ date }) => date >= today)
    return enriched.filter(({ date }) => date < today)
  }, [enriched, timing, today])

  const monthLabel = formatMonthYear(month)
  const eventDays = new Set(
    enriched
      .filter(({ date }) => date.getFullYear() === month.getFullYear() && date.getMonth() === month.getMonth())
      .map(({ date }) => date.getDate()),
  )

  const goMonth = (offset: number) =>
    setMonth((current) => new Date(current.getFullYear(), current.getMonth() + offset, 1))

  return (
    <section className="dashboard-content calendar-page">
      <PageHeader
        className="page-title-row calendar-title"
        eyebrow="Plan your progress"
        title="Calendar"
        description="Review sample classes, assignments, and exams. Live scheduling is not connected yet."
      >
        <button
          type="button"
          className="outline-button today-button"
          onClick={() => setMonth(new Date(today.getFullYear(), today.getMonth(), 1))}
        >
          Today
        </button>
      </PageHeader>

      <p className="panel-muted student-sample-note">
        Events on this page are local sample schedule data, not records from the database.
      </p>

      <div className="calendar-layout">
        <section className="calendar-panel">
          <div className="calendar-toolbar">
            <button type="button" className="calendar-nav" onClick={() => goMonth(-1)} aria-label="Previous month">
              <ChevronLeft />
            </button>
            <h2>{monthLabel}</h2>
            <button type="button" className="calendar-nav" onClick={() => goMonth(1)} aria-label="Next month">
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
                  {day && (
                    <>
                      <span>{day}</span>
                      {eventDays.has(day) && <i role="img" aria-label={`${day} has events`} />}
                    </>
                  )}
                </div>
              )
            })}
          </div>
          <div className="calendar-legend">
            <span>
              <i className="legend-blue" /> Live class
            </span>
            <span>
              <i className="legend-orange" /> Assessment
            </span>
            <span>
              <i className="legend-red" /> Exam
            </span>
          </div>
        </section>

        <section className="upcoming-panel">
          <div className="section-heading">
            <div>
              <div className="eyebrow">Stay on track</div>
              <h2>{timing === 'Past' ? 'Past events' : timing === 'All' ? 'All events' : 'Upcoming events'}</h2>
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
              <p className="panel-muted">No sample events match these filters.</p>
            ) : (
              filteredEvents.map(({ event, date }) => {
                const isPast = date < today
                return (
                  <article
                    className={`event-item ${isPast ? 'event-item-past' : ''}`}
                    key={`${event.title}-${event.date}`}
                  >
                    <span className={`event-dot ${event.accent}`} />
                    <div className="event-date">
                      <strong>{date.getDate()}</strong>
                      <span>{MONTHS[date.getMonth()].slice(0, 3)}</span>
                    </div>
                    <div className="event-details">
                      <strong>{event.title}</strong>
                      <span>{event.time}</span>
                      <small>
                        {event.label}
                        {isPast ? ' · Past' : ' · Upcoming'}
                      </small>
                    </div>
                    <button
                      type="button"
                      className="outline-button event-action"
                      disabled
                      title={`${event.action} is not available yet — sample schedule only.`}
                    >
                      {event.action}
                    </button>
                  </article>
                )
              })
            )}
          </div>
        </section>
      </div>
    </section>
  )
}
