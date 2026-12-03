'use client'

import { Search } from 'lucide-react'
import Link from 'next/link'
import { useMemo, useState } from 'react'

type Item = { number: string; name: string; email: string; status: string; program: string }

/** Find a student by name, ID, email or program, then open their full report. */
export function StudentPicker({ students }: { students: Item[] }) {
  const [q, setQ] = useState('')
  const list = useMemo(() => {
    const term = q.trim().toLowerCase()
    const all = term ? students.filter((s) => `${s.name} ${s.number} ${s.email} ${s.program}`.toLowerCase().includes(term)) : students
    return all.slice(0, 60)
  }, [q, students])
  return (
    <section className="rpt-card">
      <label className="student-courses-search rpt-picker-search">
        <Search aria-hidden />
        <input
          type="search"
          autoFocus
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder="Type a name, student ID (PPC-…), email or program"
          aria-label="Find a student"
        />
      </label>
      {list.length ? (
        <ul className="rpt-picker">
          {list.map((s) => (
            <li key={s.number}>
              <Link href={`/admin/reports/student/${encodeURIComponent(s.number)}`}>
                <span className="student-avatar">{s.name.slice(0, 2).toUpperCase()}</span>
                <span>
                  <strong>{s.name}</strong>
                  <small>
                    {s.number} · {s.program}
                    {s.email ? ` · ${s.email}` : ''}
                  </small>
                </span>
                <span className={`rpt-badge${s.status === 'active' ? ' is-good' : ''}`}>{s.status}</span>
              </Link>
            </li>
          ))}
        </ul>
      ) : (
        <p className="rpt-empty">No student matches “{q}”.</p>
      )}
      {students.length > list.length && !q ? <p className="settings-hint">Showing the first 60. Type to find others.</p> : null}
    </section>
  )
}
