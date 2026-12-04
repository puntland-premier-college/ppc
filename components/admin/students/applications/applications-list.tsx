import { ArrowLeft, ArrowRight, Globe2, Inbox, Search } from 'lucide-react'
import Link from 'next/link'

import { Notice } from '@/components/shared/notice'
import {
  APPLICATION_FILTERS,
  APPLICATION_STATUS_LABEL,
  type ApplicationFilter,
  type ApplicationListItem,
} from '@/lib/admin/online-applications-shared'
import { formatInstantInEat } from '@/lib/timezone/somalia'

const FILTER_LABEL: Record<ApplicationFilter, string> = {
  new: 'New',
  review: 'Under review',
  registration: 'Registration started',
  registered: 'Registered',
  rejected: 'Rejected',
  all: 'All',
}

const PILL: Record<string, string> = {
  submitted: 'tone-blue',
  under_review: 'tone-amber',
  draft: 'tone-orange',
  registered: 'tone-green',
  rejected: 'tone-red',
}

export function ApplicationsList({
  filter,
  query,
  result,
}: {
  filter: ApplicationFilter
  query: string
  result:
    | { ok: true; items: ApplicationListItem[]; counts: Record<ApplicationFilter, number> }
    | { ok: false; message: string }
}) {
  const link = (f: ApplicationFilter) => `/admin/students/applications?status=${f}${query ? `&q=${encodeURIComponent(query)}` : ''}`

  return (
    <section className="dashboard-content asg-page">
      <Link className="asg-back" href="/admin/students">
        <ArrowLeft size={16} aria-hidden /> Students
      </Link>
      <header className="asg-head">
        <div>
          <p className="asg-eyebrow">Admissions</p>
          <h1>Online applications</h1>
          <p className="asg-muted">
            Applications sent from the college website. Review each one, then start registration or reject it.
          </p>
        </div>
      </header>

      {!result.ok ? (
        <Notice tone="error">{result.message}</Notice>
      ) : (
        <>
          <div className="asg-toolbar">
            <nav className="asg-tabs" aria-label="Application status">
              {APPLICATION_FILTERS.map((f) => (
                <Link key={f} href={link(f)} className={f === filter ? 'active' : ''} aria-current={f === filter ? 'page' : undefined}>
                  {FILTER_LABEL[f]}
                  <span className="asg-tab-count">{result.counts[f]}</span>
                </Link>
              ))}
            </nav>
            <form className="app-search" action="/admin/students/applications">
              <input type="hidden" name="status" value={filter} />
              <Search size={16} aria-hidden />
              <input name="q" defaultValue={query} placeholder="Search name, reference, phone…" aria-label="Search applications" />
            </form>
          </div>

          {result.items.length === 0 ? (
            <div className="asg-empty">
              <Inbox size={30} aria-hidden />
              <p>{query ? 'No applications match your search.' : `No ${FILTER_LABEL[filter].toLowerCase()} applications.`}</p>
            </div>
          ) : (
            <div className="asg-card app-table-card">
              <table className="app-table">
                <thead>
                  <tr>
                    <th>Applicant</th>
                    <th>Program</th>
                    <th>Contact</th>
                    <th>Submitted</th>
                    <th>Status</th>
                    <th aria-label="Open" />
                  </tr>
                </thead>
                <tbody>
                  {result.items.map((a) => (
                    <tr key={a.id}>
                      <td>
                        <strong>{a.name}</strong>
                        <small className="app-ref">
                          <Globe2 size={12} aria-hidden /> {a.reference}
                        </small>
                      </td>
                      <td>
                        <strong>{a.programCode || '—'}</strong>
                        <small>{a.admissionType === 'transfer' ? 'Transfer' : 'New student'}</small>
                      </td>
                      <td>
                        <span>{a.phone}</span>
                        <small>{a.email}</small>
                      </td>
                      <td>{a.submittedAt ? formatInstantInEat(a.submittedAt, { includeTimezoneLabel: false }) : '—'}</td>
                      <td>
                        <span className={`asg-pill ${PILL[a.status] ?? 'tone-grey'}`}>{APPLICATION_STATUS_LABEL[a.status] ?? a.status}</span>
                      </td>
                      <td>
                        <Link className="app-open" href={`/admin/students/applications/${a.id}`}>
                          Open <ArrowRight size={14} aria-hidden />
                        </Link>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </>
      )}
    </section>
  )
}
