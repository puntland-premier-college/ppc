'use client'

import { ArrowRight, CalendarClock, ClipboardCheck, Target } from 'lucide-react'
import Link from 'next/link'
import { useMemo, useState } from 'react'

import { StatusPill, dueHint } from '@/components/assignments/shared'
import { Notice } from '@/components/shared/notice'
import { PageHeader } from '@/components/shared/page-header'
import { SearchInput } from '@/components/shared/search-input'
import type { StudentAssignmentListItem } from '@/types/assignment-live'

type Tab = 'todo' | 'submitted' | 'marked' | 'missed' | 'all'

const TABS: Array<{ key: Tab; label: string; buckets: StudentAssignmentListItem['bucket'][] | null }> = [
  { key: 'todo', label: 'To do', buckets: ['upcoming', 'returned'] },
  { key: 'submitted', label: 'Submitted', buckets: ['submitted', 'late'] },
  { key: 'marked', label: 'Marked', buckets: ['graded'] },
  { key: 'missed', label: 'Missed', buckets: ['overdue'] },
  { key: 'all', label: 'All', buckets: null },
]

const EMPTY: Record<Tab, string> = {
  todo: 'Nothing to do right now. New assignments from your instructors will appear here.',
  submitted: 'Work you submit and that is waiting to be marked appears here.',
  marked: 'Marked work and your instructor’s feedback appear here.',
  missed: 'No missed assignments. Keep it up!',
  all: 'Published assignments for your courses will appear here.',
}

export function StudentAssignmentsShell({ children }: { children: React.ReactNode }) {
  return <section className="dashboard-content asg-page">{children}</section>
}

function pillStatus(item: StudentAssignmentListItem): string {
  if (item.bucket === 'overdue') return 'overdue'
  if (item.bucket === 'upcoming') return 'not_submitted'
  return item.latestStatus
}

export function StudentAssignmentsBody({
  items,
  loadError,
}: {
  items: StudentAssignmentListItem[]
  loadError?: string | null
}) {
  const [query, setQuery] = useState('')
  const counts = useMemo(() => {
    const c: Record<Tab, number> = { todo: 0, submitted: 0, marked: 0, missed: 0, all: items.length }
    for (const t of TABS) if (t.buckets) c[t.key] = items.filter((i) => t.buckets!.includes(i.bucket)).length
    return c
  }, [items])
  const [tab, setTab] = useState<Tab>(counts.todo > 0 || items.length === 0 ? 'todo' : 'all')

  const filtered = useMemo(() => {
    const def = TABS.find((t) => t.key === tab)!
    const q = query.trim().toLowerCase()
    return items
      .filter((i) => !def.buckets || def.buckets.includes(i.bucket))
      .filter((i) => !q || `${i.title} ${i.courseCode} ${i.courseName}`.toLowerCase().includes(q))
      .sort((a, b) => {
        // Work sent back first, then soonest due.
        if (a.bucket === 'returned' && b.bucket !== 'returned') return -1
        if (b.bucket === 'returned' && a.bucket !== 'returned') return 1
        return (a.dueDate ?? '9999').localeCompare(b.dueDate ?? '9999')
      })
  }, [items, tab, query])

  return (
    <>
      <PageHeader
        className="assignments-header"
        eyebrow="My learning"
        title="Assignments"
        description="Open an assignment to read the instructions, submit your work and see your mark and feedback."
      />

      {loadError ? <Notice tone="error">{loadError}</Notice> : null}

      <div className="asg-toolbar">
        <div className="asg-tabs" role="tablist" aria-label="Assignment status">
          {TABS.map((t) => (
            <button
              key={t.key}
              type="button"
              role="tab"
              aria-selected={tab === t.key}
              className={tab === t.key ? 'active' : ''}
              onClick={() => setTab(t.key)}
            >
              {t.label}
              <span className="asg-tab-count">{counts[t.key]}</span>
            </button>
          ))}
        </div>
        <SearchInput value={query} onChange={setQuery} placeholder="Search assignments" label="Search assignments" />
      </div>

      {filtered.length === 0 ? (
        <div className="asg-empty">
          <ClipboardCheck size={30} aria-hidden />
          <p>{query ? 'No assignments match your search.' : EMPTY[tab]}</p>
        </div>
      ) : (
        <div className="asg-grid">
          {filtered.map((item) => {
            const due = item.bucket === 'upcoming' || item.bucket === 'returned' ? dueHint(item.dueDate) : null
            return (
              <Link key={item.id} href={`/student/assignments/${item.id}`} className={`asg-tile bucket-${item.bucket}`}>
                <div className="asg-tile-top">
                  <span className="asg-eyebrow">{item.courseCode}</span>
                  <StatusPill status={pillStatus(item)} />
                </div>
                <h2>{item.title}</h2>
                <p className="asg-muted">{item.courseName}</p>
                <div className="asg-tile-meta">
                  <span>
                    <CalendarClock size={14} aria-hidden /> {item.dueDate ? item.dueLabel : 'No due date'}
                  </span>
                  <span>
                    <Target size={14} aria-hidden />
                    {item.bucket === 'graded' && item.latestScore != null
                      ? `${item.latestScore} / ${item.maxScore}`
                      : `${item.maxScore} pts`}
                  </span>
                </div>
                <div className="asg-tile-foot">
                  {item.bucket === 'returned' ? (
                    <b className="tone-orange-text">Fix and submit again</b>
                  ) : due ? (
                    <b className={`tone-${due.tone}-text`}>{due.text}</b>
                  ) : (
                    <span />
                  )}
                  <ArrowRight size={16} aria-hidden />
                </div>
              </Link>
            )
          })}
        </div>
      )}
    </>
  )
}
