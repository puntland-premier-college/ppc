import {
  Banknote,
  BookOpenCheck,
  ClipboardCheck,
  GraduationCap,
  ListChecks,
  UserPlus,
  UserRound,
  Users,
} from 'lucide-react'
import type { Metadata } from 'next'
import Link from 'next/link'
import type { ReactNode } from 'react'

import { KpiTiles } from '@/components/reports/charts'
import { ReportHeader } from '@/components/reports/report-header'
import { Notice } from '@/components/shared/notice'
import { loadReportsOverview } from '@/lib/admin/reports/insights'

export const metadata: Metadata = { title: 'Reports' }
export const dynamic = 'force-dynamic'

const usd = (v: number) => `USD ${v.toLocaleString('en-US', { maximumFractionDigits: 0 })}`

const REPORTS: Array<{ href: string; title: string; text: string; icon: ReactNode; featured?: boolean }> = [
  {
    href: '/admin/reports/student',
    title: 'Student report',
    text: 'Everything about one student on one page: programs, courses, attendance, results, fees and certificates. Ready to print.',
    icon: <UserRound />,
    featured: true,
  },
  { href: '/admin/reports/students', title: 'Students', text: 'How many students, by program, status, gender and level, and new students per month.', icon: <Users /> },
  { href: '/admin/reports/finance', title: 'Finance', text: 'Billed, collected and owed; collections per month and method; who owes the most.', icon: <Banknote /> },
  { href: '/admin/reports/results', title: 'Exam results', text: 'Average and pass rate for every exam, and how scores are spread.', icon: <BookOpenCheck /> },
  { href: '/admin/reports/attendance', title: 'Attendance', text: 'Attendance per course and every student below 75%.', icon: <ListChecks /> },
  { href: '/admin/reports/teaching', title: 'Instructors & courses', text: 'Courses, students and exams per instructor; students and lessons per course.', icon: <GraduationCap /> },
  { href: '/admin/reports/admissions', title: 'Admissions', text: 'Registrations per month, by program, status and type (new or transfer).', icon: <UserPlus /> },
  {
    href: '/admin/reports/program-enrollment-census',
    title: 'Enrollment census',
    text: 'Enrollment records by program and status, with filters by year, semester and date.',
    icon: <ClipboardCheck />,
  },
]

export default async function Page() {
  const result = await loadReportsOverview()
  const o = result.ok ? result.data : null
  return (
    <section className="dashboard-content rpt-page">
      <ReportHeader
        back={null}
        eyebrow="Administration"
        title="Reports"
        description="Clear numbers and charts from live records. Open a report, print it, or download the data as CSV."
      />
      {!result.ok ? <Notice tone="error">{result.message}</Notice> : null}
      {o ? (
        <KpiTiles
          items={[
            { label: 'Students', value: String(o.students), note: `${o.activeStudents} active` },
            { label: 'Instructors', value: String(o.instructors), note: 'active' },
            { label: 'Courses running', value: String(o.activeCourses) },
            {
              label: 'Fees collected',
              value: usd(o.collected),
              note: o.collectionRate === null ? 'nothing billed yet' : `${o.collectionRate}% of ${usd(o.billed)}`,
              tone: o.collectionRate === null ? undefined : o.collectionRate >= 75 ? 'good' : 'warn',
            },
            {
              label: 'Attendance',
              value: o.attendanceAverage === null ? '—' : `${o.attendanceAverage}%`,
              note: 'average across courses',
              tone: o.attendanceAverage === null ? undefined : o.attendanceAverage >= 75 ? 'good' : 'bad',
            },
            { label: 'Certificates', value: String(o.certificates), note: 'issued' },
          ]}
        />
      ) : null}
      <h2 className="rpt-section-title">Choose a report</h2>
      <div className="rpt-home">
        {REPORTS.map((r) => (
          <Link key={r.href} href={r.href} className={`rpt-home-card${r.featured ? ' is-featured' : ''}`}>
            <span className="rpt-home-icon" aria-hidden>
              {r.icon}
            </span>
            <div>
              <strong>{r.title}</strong>
              <span>{r.text}</span>
            </div>
          </Link>
        ))}
      </div>
    </section>
  )
}
