'use client'

import { ArrowRight, Check, GraduationCap } from 'lucide-react'
import Link from 'next/link'
import { useState } from 'react'

import { SearchInput } from '@/components/shared/search-input'
import { StatusBadge } from '@/components/shared/status-badge'
import { adminActivity } from '@/data/activity'
import { programs } from '@/data/programs'
import { resolveProgramName } from '@/data/resolve'
import { recentStudents } from '@/data/students'
import { getInitials } from '@/lib/format'

const activePrograms = programs.filter((program) => program.status === 'Active')

const pendingActions = [
  { label: 'Pending student applications', count: 24, href: '/admin/enrollments' },
  { label: 'Courses awaiting approval', count: 6, href: '/admin/courses' },
  { label: 'Instructor accounts awaiting approval', count: 3, href: '/admin/instructors' },
  { label: 'Certificates awaiting review', count: 8 },
]

export function AdminDashboard({ greetingName }: { greetingName: string }) {
  const [query, setQuery] = useState('')
  const filteredStudents = recentStudents.filter((item) =>
    `${item.name} ${item.id} ${resolveProgramName(item.programId)}`.toLowerCase().includes(query.toLowerCase()),
  )
  return (
    <>
      <section className="dashboard-content admin-dashboard-page">
        <div className="admin-welcome">
          <div>
            <div className="eyebrow orange-text">Administrative control center</div>
            <h1>Good morning, {greetingName}</h1>
            <p>Here&apos;s an overview of your PPC learning platform.</p>
          </div>
          <span className="admin-date">29 September 2026</span>
        </div>
        <div className="admin-stat-grid">
          {[
            ['Total Students', '1,248'],
            ['Total Instructors', '86'],
            ['Total Programs', '12'],
            ['Total Courses', '74'],
            ['Active Students', '1,106'],
            ['Active Courses', '68'],
            ['Pending Applications', '24'],
            ['Certificates Issued', '932'],
          ].map(([label, value], index) => (
            <div className={`admin-stat-card ${index > 3 ? 'secondary' : ''}`} key={label}>
              <span>{label}</span>
              <strong>{value}</strong>
              <small>
                {index === 0
                  ? '+8.4% this month'
                  : index === 4
                    ? '88.6% of total'
                    : index === 6
                      ? 'Requires review'
                      : 'Across all programs'}
              </small>
            </div>
          ))}
        </div>
        <section className="admin-enrollment-panel">
          <div className="section-heading">
            <div>
              <div className="eyebrow">Student enrollment overview</div>
              <h2>Enrollment activity</h2>
            </div>
            <span className="results-count">September 2026</span>
          </div>
          <div className="enrollment-summary">
            <div>
              <strong>86</strong>
              <span>New students this month</span>
            </div>
            <div>
              <strong>1,106</strong>
              <span>Active enrollments</span>
            </div>
            <div>
              <strong>142</strong>
              <span>Completed programs</span>
            </div>
            <div>
              <strong>24</strong>
              <span>Pending applications</span>
            </div>
          </div>
          <div className="enrollment-bars">
            {['Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep'].map((month, index) => (
              <div key={month}>
                <span style={{ height: `${35 + index * 9}%` }} />
                <small>{month}</small>
              </div>
            ))}
          </div>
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
            {activePrograms.map((program) => (
              <div className="admin-program-row" key={program.code}>
                <span className="admin-program-icon">
                  <GraduationCap />
                </span>
                <div>
                  <strong>{program.name}</strong>
                  <span>
                    {program.type} · {program.students} students · {program.units} courses
                  </span>
                </div>
                <span className="admin-active-status">{program.status}</span>
                <Link className="text-link" href={`/admin/programs/${program.code}`}>
                  View <ArrowRight />
                </Link>
              </div>
            ))}
          </section>
          <section className="admin-panel pending-panel">
            <div className="eyebrow">Requires attention</div>
            <h2>Pending actions</h2>
            {pendingActions.map((action) => (
              <div className="pending-action" key={action.label}>
                <span>{action.label}</span>
                <strong>{action.count}</strong>
                {action.href ? (
                  <Link className="text-link" href={action.href}>
                    Review <ArrowRight />
                  </Link>
                ) : (
                  <button className="text-link">
                    Review <ArrowRight />
                  </button>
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
              <button className="text-link">
                View all <ArrowRight />
              </button>
            </div>
            <div className="admin-activity-list">
              {adminActivity.map((item) => (
                <div className="admin-activity" key={item.text}>
                  <span className="activity-dot">
                    <Check />
                  </span>
                  <div>
                    <strong>{item.text}</strong>
                    <span>{item.entity}</span>
                  </div>
                  <small>{item.time}</small>
                </div>
              ))}
            </div>
          </section>
          <section className="admin-panel quick-panel">
            <div className="eyebrow">Shortcuts</div>
            <h2>Quick actions</h2>
            <div className="quick-actions">
              {['Add Student', 'Add Instructor', 'Create Program', 'Create Course', 'Issue Certificate'].map((label) => (
                <button key={label} onClick={() => alert(`${label} is available in the prototype.`)}>
                  <span>+</span>
                  {label}
                </button>
              ))}
            </div>
          </section>
        </div>
        <section className="admin-panel recent-students-panel">
          <div className="section-heading">
            <div>
              <div className="eyebrow">Latest registrations</div>
              <h2>Recent students</h2>
            </div>
            <SearchInput value={query} onChange={setQuery} placeholder="Search students" label="Search recent students" />
          </div>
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
                    <td>{resolveProgramName(item.programId)}</td>
                    <td>{item.date}</td>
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
                  {item.id} · {resolveProgramName(item.programId)}
                </p>
                <small>Registered {item.date}</small>
                <Link className="text-link" href={`/admin/students/${item.id}`}>
                  View <ArrowRight />
                </Link>
              </article>
            ))}
          </div>
        </section>
      </section>
    </>
  )
}
