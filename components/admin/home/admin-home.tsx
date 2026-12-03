import {
  AlertTriangle,
  ArrowRight,
  BarChart3,
  BookOpen,
  CalendarCheck,
  CheckCircle2,
  CircleDollarSign,
  GraduationCap,
  Receipt,
  UserPlus,
  Users,
  Wallet,
} from 'lucide-react'
import Link from 'next/link'
import type { ReactNode } from 'react'

import { BarList, ChartCard, ColumnChart } from '@/components/reports/charts'
import type { AdminHome } from '@/lib/admin/home'
import { ATTENDANCE_THRESHOLD } from '@/lib/attendance/shared'
import { formatCalendarDate, formatInstantInEat } from '@/lib/timezone/somalia'

const usd = (v: number) =>
  `$${v.toLocaleString('en-US', { minimumFractionDigits: 0, maximumFractionDigits: 2 })}`

function greeting(): string {
  const hour = Number(
    new Intl.DateTimeFormat('en-GB', { hour: 'numeric', hour12: false, timeZone: 'Africa/Mogadishu' }).format(new Date()),
  )
  if (hour < 12) return 'Good morning'
  if (hour < 17) return 'Good afternoon'
  return 'Good evening'
}

function Stat({
  icon,
  label,
  value,
  note,
  href,
  tone = 'blue',
}: {
  icon: ReactNode
  label: string
  value: string
  note?: string
  href?: string
  tone?: 'blue' | 'green' | 'orange' | 'red' | 'violet' | 'teal'
}) {
  const body = (
    <>
      <span className={`home-stat-icon tone-${tone}`} aria-hidden>
        {icon}
      </span>
      <span className="home-stat-label">{label}</span>
      <strong className="home-stat-value">{value}</strong>
      {note ? <small className="home-stat-note">{note}</small> : null}
    </>
  )
  return href ? (
    <Link href={href} className="home-stat">
      {body}
    </Link>
  ) : (
    <div className="home-stat">{body}</div>
  )
}

export function AdminHomeView({ name, data }: { name: string; data: AdminHome }) {
  const { can, people, finance, attendance } = data
  const today = new Intl.DateTimeFormat('en-GB', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    year: 'numeric',
    timeZone: 'Africa/Mogadishu',
  }).format(new Date())

  const actions = [
    can.manageStudents && { href: '/admin/students/new', label: 'Register student', icon: <UserPlus size={16} /> },
    can.manageFinance && { href: '/admin/finance/payments', label: 'Record payment', icon: <Receipt size={16} /> },
    (can.students || can.courses) && { href: '/admin/attendance', label: 'Attendance', icon: <CalendarCheck size={16} /> },
    can.reports && { href: '/admin/reports', label: 'Reports', icon: <BarChart3 size={16} /> },
  ].filter(Boolean) as Array<{ href: string; label: string; icon: ReactNode }>

  const hasCharts = Boolean(finance || (data.studentsByProgram && data.studentsByProgram.length))

  return (
    <div className="dashboard-content home-page rpt-page">
      <section className="home-hero">
        <div>
          <p className="home-date">{today}</p>
          <h1>
            {greeting()}, {name}
          </h1>
          <p className="home-sub">Here is how the college is doing today.</p>
        </div>
        {actions.length ? (
          <nav className="home-actions" aria-label="Quick actions">
            {actions.map((a) => (
              <Link key={a.href} href={a.href} className="home-action">
                {a.icon}
                {a.label}
              </Link>
            ))}
          </nav>
        ) : null}
      </section>

      <section className="home-stats" aria-label="Key numbers">
        {people && can.students ? (
          <Stat
            icon={<GraduationCap size={20} />}
            label="Students"
            value={people.activeStudents.toLocaleString('en-US')}
            note={`active · ${people.students} registered`}
            href="/admin/students"
            tone="blue"
          />
        ) : null}
        {people && can.instructors ? (
          <Stat icon={<Users size={20} />} label="Instructors" value={String(people.instructors)} note="active" href="/admin/instructors" tone="violet" />
        ) : null}
        {people && can.courses ? (
          <Stat icon={<BookOpen size={20} />} label="Courses running" value={String(people.courses)} note="active classes" href="/admin/courses" tone="teal" />
        ) : null}
        {finance ? (
          <>
            <Stat
              icon={<CircleDollarSign size={20} />}
              label="Collected this month"
              value={usd(finance.collectedThisMonth)}
              note={`${usd(finance.collected)} collected in total`}
              href="/admin/finance/payments"
              tone="green"
            />
            <Stat
              icon={<Wallet size={20} />}
              label="Still owed"
              value={usd(finance.outstanding)}
              note={finance.overdue ? `${usd(finance.overdue)} overdue` : 'Nothing overdue'}
              href="/admin/reports/finance"
              tone={finance.overdue ? 'red' : 'orange'}
            />
          </>
        ) : null}
        {attendance ? (
          <Stat
            icon={<CalendarCheck size={20} />}
            label="Attendance"
            value={attendance.average == null ? '—' : `${attendance.average}%`}
            note={attendance.average == null ? 'No classes marked yet' : `average · goal ${ATTENDANCE_THRESHOLD}%`}
            href="/admin/reports/attendance"
            tone={attendance.average != null && attendance.average < ATTENDANCE_THRESHOLD ? 'red' : 'teal'}
          />
        ) : null}
      </section>

      <div className="home-grid">
        <section className="home-card home-attention" aria-labelledby="attention-title">
          <header className="home-card-head">
            <h2 id="attention-title">Needs your attention</h2>
            {data.attention.length ? <span className="home-count">{data.attention.length}</span> : null}
          </header>
          {data.attention.length ? (
            <ul>
              {data.attention.map((item) => (
                <li key={item.key}>
                  <Link href={item.href} className={`home-todo tone-${item.tone}`}>
                    <span className="home-todo-num">{item.count}</span>
                    <span className="home-todo-text">
                      <strong>{item.label}</strong>
                      <small>{item.detail}</small>
                    </span>
                    <ArrowRight size={16} aria-hidden />
                  </Link>
                </li>
              ))}
            </ul>
          ) : (
            <div className="home-clear">
              <CheckCircle2 size={28} aria-hidden />
              <strong>All clear</strong>
              <small>Nothing is waiting for you right now.</small>
            </div>
          )}
        </section>

        {finance ? (
          <div className="home-chart">
            <ChartCard
              title="Money collected"
              subtitle={`Last 6 months · ${finance.collectionRate == null ? 'nothing billed yet' : `${finance.collectionRate}% of billed fees collected`}`}
              table={{ columns: ['Month', 'Collected (USD)'], rows: finance.byMonth.map((m) => [m.label, m.value]) }}
            >
              <ColumnChart
                points={finance.byMonth.map((m) => ({ label: m.label, values: { collected: m.value } }))}
                series={[{ key: 'collected', label: 'Collected' }]}
                unit="USD"
                height={220}
              />
            </ChartCard>
          </div>
        ) : null}
      </div>

      {hasCharts || data.recentStudents || finance ? (
        <div className="home-grid home-grid-3">
          {data.studentsByProgram && data.studentsByProgram.length ? (
            <ChartCard
              title="Students by program"
              subtitle="Registered students"
              table={{ columns: ['Program', 'Students'], rows: data.studentsByProgram.map((d) => [d.label, d.value]) }}
            >
              <BarList data={data.studentsByProgram} unit="students" />
            </ChartCard>
          ) : null}

          {finance ? (
            <section className="home-card">
              <header className="home-card-head">
                <h2>Latest payments</h2>
                <Link href="/admin/finance/payments" className="home-link">
                  View all <ArrowRight size={14} aria-hidden />
                </Link>
              </header>
              {finance.recentPayments.length ? (
                <ul className="home-list">
                  {finance.recentPayments.map((p) => (
                    <li key={p.id}>
                      <span className="home-avatar tone-green" aria-hidden>
                        <CircleDollarSign size={16} />
                      </span>
                      <span className="home-list-main">
                        <strong>{p.name}</strong>
                        <small>
                          {p.method} · {p.at ? formatInstantInEat(p.at, { includeTimezoneLabel: false }) : ''}
                        </small>
                      </span>
                      <span className="home-amount">{usd(p.amount)}</span>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="home-empty">No payments recorded yet.</p>
              )}
            </section>
          ) : null}

          {data.recentStudents ? (
            <section className="home-card">
              <header className="home-card-head">
                <h2>New students</h2>
                <Link href="/admin/students" className="home-link">
                  View all <ArrowRight size={14} aria-hidden />
                </Link>
              </header>
              {data.recentStudents.length ? (
                <ul className="home-list">
                  {data.recentStudents.map((st) => (
                    <li key={st.number}>
                      <Link href={`/admin/students/${encodeURIComponent(st.number)}`} className="home-list-row">
                        <span className="home-avatar tone-blue" aria-hidden>
                          {st.name
                            .split(/\s+/)
                            .slice(0, 2)
                            .map((w) => w[0])
                            .join('')
                            .toUpperCase()}
                        </span>
                        <span className="home-list-main">
                          <strong>{st.name}</strong>
                          <small>
                            {st.number} · {st.program}
                          </small>
                        </span>
                        <span className="home-date-sm">{st.date ? formatCalendarDate(st.date) : ''}</span>
                      </Link>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="home-empty">No students registered yet.</p>
              )}
            </section>
          ) : null}
        </div>
      ) : null}

      {!people && !finance && !attendance ? (
        <div className="home-card home-clear">
          <AlertTriangle size={24} aria-hidden />
          <strong>Nothing to show for your role</strong>
          <small>Use the menu on the left to open the sections you can work in.</small>
        </div>
      ) : null}
    </div>
  )
}
