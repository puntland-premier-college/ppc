'use client'

import { ChevronLeft, ChevronRight } from 'lucide-react'
import { useState } from 'react'

import { FilterTabs } from '@/components/shared/filter-tabs'
import { PageHeader } from '@/components/shared/page-header'
import { calendarEvents } from '@/data/schedule'
import { formatMonthYear } from '@/lib/format'

export function StudentCalendar() {
  const [month, setMonth] = useState(new Date(2026, 8, 1))
  const [filter, setFilter] = useState('All')
  const firstDay = new Date(month.getFullYear(), month.getMonth(), 1).getDay()
  const daysInMonth = new Date(month.getFullYear(), month.getMonth() + 1, 0).getDate()
  const cells = Array.from({ length: firstDay + daysInMonth }, (_, index) => (index < firstDay ? null : index - firstDay + 1))
  const filteredEvents = calendarEvents.filter(
    (event) =>
      filter === 'All' ||
      (filter === 'Live Classes' && event.type === 'Live Class') ||
      (filter === 'Assignments' && ['Assignment', 'Quiz'].includes(event.type)) ||
      (filter === 'Exams' && event.type === 'Exam'),
  )
  const monthLabel = formatMonthYear(month)
  const eventDays = new Set(filteredEvents.filter((event) => event.date.endsWith(monthLabel)).map((event) => event.day))
  const goMonth = (offset: number) => setMonth((current) => new Date(current.getFullYear(), current.getMonth() + offset, 1))
  return (
    <>
      <section className="dashboard-content calendar-page">
        <PageHeader
          className="page-title-row calendar-title"
          eyebrow="Plan your progress"
          title="Calendar"
          description="Keep track of your classes, assignments, and exams."
        >
          <button className="outline-button today-button" onClick={() => setMonth(new Date(2026, 8, 1))}>
            Today
          </button>
        </PageHeader>
        <div className="calendar-layout">
          <section className="calendar-panel">
            <div className="calendar-toolbar">
              <button className="calendar-nav" onClick={() => goMonth(-1)} aria-label="Previous month">
                <ChevronLeft />
              </button>
              <h2>{monthLabel}</h2>
              <button className="calendar-nav" onClick={() => goMonth(1)} aria-label="Next month">
                <ChevronRight />
              </button>
            </div>
            <div className="calendar-weekdays">
              {['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].map((day) => (
                <span key={day}>{day}</span>
              ))}
            </div>
            <div className="calendar-grid">
              {cells.map((day, index) => (
                <div className={`calendar-day ${day === 24 && month.getMonth() === 8 ? 'today' : ''}`} key={`${monthLabel}-${index}`}>
                  {day && (
                    <>
                      <span>{day}</span>
                      {eventDays.has(day) && <i role="img" aria-label={`${day} has events`} />}
                    </>
                  )}
                </div>
              ))}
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
                <h2>Upcoming events</h2>
              </div>
              <span className="results-count">{filteredEvents.length} events</span>
            </div>
            <FilterTabs
              className="event-filters"
              options={['All', 'Live Classes', 'Assignments', 'Exams']}
              value={filter}
              onChange={setFilter}
            />
            <div className="event-list">
              {filteredEvents.map((event) => (
                <article className="event-item" key={event.title}>
                  <span className={`event-dot ${event.accent}`} />
                  <div className="event-date">
                    <strong>{event.date.split(' ')[0]}</strong>
                    <span>{event.date.split(' ')[1].slice(0, 3)}</span>
                  </div>
                  <div className="event-details">
                    <strong>{event.title}</strong>
                    <span>{event.time}</span>
                    <small>{event.course}</small>
                  </div>
                  <button className="outline-button event-action">{event.action}</button>
                </article>
              ))}
            </div>
          </section>
        </div>
      </section>
    </>
  )
}
