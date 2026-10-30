'use client'

import { ArrowRight, GraduationCap } from 'lucide-react'
import Link from 'next/link'
import { useMemo, useState } from 'react'

import { Notice } from '@/components/shared/notice'
import { SearchInput } from '@/components/shared/search-input'
import { StatusBadge } from '@/components/shared/status-badge'
import type { AdminOverviewResult } from '@/lib/admin/overview'
import { getInitials } from '@/lib/format'

type OverviewOk = Extract<AdminOverviewResult, { ok: true }>

function StatCard({
  label,
  value,
  hint,
  available,
  secondary,
  href,
}: {
  label: string
  value: string | null
  hint: string
  available: boolean
  secondary?: boolean
  href?: string
}) {
  const body = (
    <>
      <span>{label}</span>
      <strong>{available && value !== null ? value : '—'}</strong>
      <small>{available ? hint : 'Unavailable'}</small>
    </>
  )
  if (href && available) {
    return (
      <Link
        className={`admin-stat-card ${secondary ? 'secondary' : ''}`}
        href={href}
      >
        {body}
      </Link>
    )
  }
  return (
    <div className={`admin-stat-card ${secondary ? 'secondary' : ''}`}>
      {body}
    </div>
  )
}

export function AdminDashboard({
  greetingName,
  overview,
}: {
  greetingName: string
  overview: AdminOverviewResult
}) {
  const [query, setQuery] = useState('')

  const recentStudents = overview.ok ? overview.recentStudents : []
  const filteredStudents = useMemo(
    () =>
      recentStudents.filter((item) =>
        `${item.name} ${item.id} ${item.programLabel}`
          .toLowerCase()
          .includes(query.toLowerCase()),
      ),
    [recentStudents, query],
  )

  if (!overview.ok) {
    return (
      <section className="dashboard-content admin-dashboard-page">
        <div className="admin-welcome">
          <div>
            <div className="eyebrow orange-text">Administrative control center</div>
            <h1>Welcome, {greetingName}</h1>
            <p>Here&apos;s an overview of your PPC learning platform.</p>
          </div>
        </div>
        <Notice tone="error">{overview.message}</Notice>
      </section>
    )
  }

  const data: OverviewOk = overview
  const maxBar = Math.max(1, ...data.enrollment.months.map((m) => m.count))
  const hasEnrollmentActivity = data.enrollment.months.some((m) => m.count > 0)

  return (
    <section className="dashboard-content admin-dashboard-page">
      <div className="admin-welcome">
        <div>
          <div className="eyebrow orange-text">Administrative control center</div>
          <h1>
            {data.greetingLabel}, {greetingName}
          </h1>
          <p>Here&apos;s an overview of your PPC learning platform.</p>
        </div>
        <span className="admin-date">{data.greetingDate}</span>
      </div>

      {data.certificatesNote ? (
        <p className="panel-muted" style={{ marginBottom: 14 }}>
          {data.certificatesNote}
        </p>
      ) : null}

      <div className="admin-stat-grid">
        {data.stats.map((stat, index) => (
          <StatCard
            key={stat.label}
            label={stat.label}
            value={stat.value}
            hint={stat.hint}
            available={stat.available}
            secondary={index > 3}
            href={stat.href}
          />
        ))}
      </div>

      <section className="admin-enrollment-panel">
        <div className="section-heading">
          <div>
            <div className="eyebrow">Student enrollment overview</div>
            <h2>Enrollment activity</h2>
          </div>
          <span className="results-count">{data.enrollment.rangeLabel}</span>
        </div>
        <div className="enrollment-summary">
          <div>
            <strong>{data.enrollment.newThisMonth}</strong>
            <span>New enrollments this month</span>
          </div>
          <div>
            <strong>{data.enrollment.activeEnrollments}</strong>
            <span>Active enrollments</span>
          </div>
          <div>
            <strong>{data.enrollment.completedEnrollments}</strong>
            <span>Completed enrollments</span>
          </div>
          <div>
            <strong>{data.enrollment.pendingEnrollments}</strong>
            <span>Pending enrollments</span>
          </div>
        </div>
        {hasEnrollmentActivity ? (
          <div className="enrollment-bars" aria-label="Monthly enrollment counts">
            {data.enrollment.months.map((month) => (
              <div key={month.key}>
                <span
                  style={{
                    height: `${Math.max(8, Math.round((month.count / maxBar) * 100))}%`,
                  }}
                  title={`${month.label}: ${month.count}`}
                />
                <small>
                  {month.label}
                  <br />
                  {month.count}
                </small>
              </div>
            ))}
          </div>
        ) : (
          <p className="panel-muted" style={{ marginTop: 12 }}>
            No enrollments recorded in this period. Chart values are not fabricated.
          </p>
        )}
      </section>

      <div className="admin-main-grid">
        <section className="admin-panel programs-panel">
          <div className="section-heading">
            <div>
              <div className="eyebrow">Program management</div>
              <h2>Programs overview</h2>
            </div>
            <Link className="text-link" href="/admin/programs">
              View all <ArrowRight />
            </Link>
          </div>
          {data.programs.length === 0 ? (
            <p className="panel-muted">No programs found.</p>
          ) : (
            data.programs.map((program) => (
              <div className="admin-program-row" key={program.code}>
                <span className="admin-program-icon">
                  <GraduationCap />
                </span>
                <div>
                  <strong>{program.name}</strong>
                  <span>
                    {program.type} · {program.studentCount} enrolled ·{" "}
                    {program.courseCount} courses
                  </span>
                </div>
                <span className="admin-active-status">{program.status}</span>
                <Link className="text-link" href={`/admin/programs/${program.code}`}>
                  View <ArrowRight />
                </Link>
              </div>
            ))
          )}
        </section>

        <section className="admin-panel pending-panel">
          <div className="eyebrow">Requires attention</div>
          <h2>Pending actions</h2>
          {data.pendingActions.map((action) => (
            <div className="pending-action" key={action.label}>
              <span>
                {action.label}
                {action.note ? (
                  <small className="enrollment-id" style={{ display: 'block', marginTop: 4 }}>
                    {action.note}
                  </small>
                ) : null}
              </span>
              <strong>{action.available && action.count !== null ? action.count : '—'}</strong>
              {action.available && action.href ? (
                <Link className="text-link" href={action.href}>
                  Review <ArrowRight />
                </Link>
              ) : (
                <span className="enrollment-id">Unavailable</span>
              )}
            </div>
          ))}
        </section>
      </div>

      <div className="admin-bottom-grid">
        <section className="admin-panel activity-panel">
          <div className="section-heading">
            <div>
              <div className="eyebrow">Platform activity</div>
              <h2>Recent activity</h2>
            </div>
          </div>
          <p className="panel-muted">{data.activity.message}</p>
        </section>
        <section className="admin-panel quick-panel">
          <div className="eyebrow">Shortcuts</div>
          <h2>Quick actions</h2>
          <div className="quick-actions">
            <Link href="/admin/students">
              <span>+</span>
              Students
            </Link>
            <Link href="/admin/instructors">
              <span>+</span>
              Instructors
            </Link>
            <Link href="/admin/programs">
              <span>+</span>
              Programs
            </Link>
            <Link href="/admin/courses">
              <span>+</span>
              Courses
            </Link>
            <Link href="/admin/enrollments">
              <span>+</span>
              Enrollments
            </Link>
          </div>
        </section>
      </div>

      <section className="admin-panel recent-students-panel">
        <div className="section-heading">
          <div>
            <div className="eyebrow">Latest registrations</div>
            <h2>Recent students</h2>
          </div>
          <SearchInput
            value={query}
            onChange={setQuery}
            placeholder="Search students"
            label="Search recent students"
          />
        </div>
        {recentStudents.length === 0 ? (
          <p className="panel-muted">No students found.</p>
        ) : filteredStudents.length === 0 ? (
          <p className="panel-muted">No students match the current search.</p>
        ) : (
          <>
            <div className="admin-student-table-wrap">
              <table className="admin-student-table">
                <caption className="sr-only">Recent students</caption>
                <thead>
                  <tr>
                    <th>Student</th>
                    <th>Student ID</th>
                    <th>Program</th>
                    <th>Registration Date</th>
                    <th>Status</th>
                    <th>Action</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredStudents.map((item) => (
                    <tr key={item.id}>
                      <td>
                        <span className="admin-student-name">
                          <span className="student-avatar">{getInitials(item.name)}</span>
                          <strong>{item.name}</strong>
                        </span>
                      </td>
                      <td>{item.id}</td>
                      <td>{item.programLabel}</td>
                      <td>{item.registeredAt}</td>
                      <td>
                        <StatusBadge status={item.status} />
                      </td>
                      <td>
                        <Link className="text-link" href={`/admin/students/${item.id}`}>
                          View <ArrowRight />
                        </Link>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <div className="admin-student-cards">
              {filteredStudents.map((item) => (
                <article key={item.id}>
                  <div className="admin-student-name">
                    <span className="student-avatar">{getInitials(item.name)}</span>
                    <strong>{item.name}</strong>
                    <StatusBadge status={item.status} />
                  </div>
                  <p>
                    {item.id} · {item.programLabel}
                  </p>
                  <small>Registered {item.registeredAt}</small>
                  <Link className="text-link" href={`/admin/students/${item.id}`}>
                    View <ArrowRight />
                  </Link>
                </article>
              ))}
            </div>
          </>
        )}
      </section>
    </section>
  )
}
