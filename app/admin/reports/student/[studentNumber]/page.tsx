import { AlertTriangle, CheckCircle2 } from 'lucide-react'
import type { Metadata } from 'next'
import Link from 'next/link'
import { notFound } from 'next/navigation'

import { BarList, ChartCard, DataTable, Donut, KpiTiles } from '@/components/reports/charts'
import { ReportHeader } from '@/components/reports/report-header'
import { Notice } from '@/components/shared/notice'
import { loadStudentReport } from '@/lib/admin/reports/student-report'
import { ATTENDANCE_THRESHOLD, attendanceStanding } from '@/lib/attendance/shared'
import { formatLongDate } from '@/lib/certificates/shared'
import { getInitials } from '@/lib/format'
import { formatCalendarDate, formatInstantInEat } from '@/lib/timezone/somalia'

export const dynamic = 'force-dynamic'

type Props = { params: Promise<{ studentNumber: string }> }

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { studentNumber } = await params
  return { title: `Student report · ${decodeURIComponent(studentNumber)}` }
}

const usd = (v: number) => `USD ${v.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`
const title = (v: string) => (v ? v.replace(/_/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase()) : '—')

export default async function Page({ params }: Props) {
  const { studentNumber } = await params
  const number = decodeURIComponent(studentNumber)
  const result = await loadStudentReport(number)
  if (!result.ok && result.notFound) notFound()
  if (!result.ok) {
    return (
      <section className="dashboard-content rpt-page">
        <ReportHeader eyebrow="Student report" title={number} description="" back={{ href: '/admin/reports/student', label: 'Find another student' }} />
        <Notice tone="error">{result.message}</Notice>
      </section>
    )
  }
  const r = result.report
  const p = r.profile
  const a = p?.admission
  const st = r.statement
  const attStanding = attendanceStanding(r.summary.attendance)

  return (
    <section className="dashboard-content rpt-page rpt-student">
      <ReportHeader
        eyebrow="Student report"
        title={r.student.name}
        description="Complete record from live data."
        back={{ href: '/admin/reports/student', label: 'Find another student' }}
        actions={
          <Link className="outline-button" href={`/admin/students/${encodeURIComponent(r.student.id)}`}>
            Open profile
          </Link>
        }
      />

      <div className="rpt-profile">
        {p?.photoUrl ? (
          // Signed short-lived URL from a private bucket.
          // eslint-disable-next-line @next/next/no-img-element
          <img src={p.photoUrl} alt={`Photo of ${r.student.name}`} />
        ) : (
          <span className="student-avatar large">{getInitials(r.student.name)}</span>
        )}
        <div>
          <p className="eyebrow orange-text">{r.student.id}</p>
          <h1>{r.student.name}</h1>
          <p>
            {p?.program ? `${p.program.code} · ${p.program.name}` : 'No program'}
            {p?.academicYear ? ` · ${p.academicYear}` : ''}
            {p?.semester ? ` — ${p.semester}` : ''}
          </p>
          <p>{[r.student.email, a?.phone || r.student.phone].filter(Boolean).join(' · ')}</p>
        </div>
        <span className={`rpt-badge${r.student.status === 'Active' ? ' is-good' : ' is-warn'}`}>{r.student.status}</span>
      </div>

      <KpiTiles
        items={[
          { label: 'Courses', value: String(r.summary.courses) },
          {
            label: 'Attendance',
            value: r.summary.attendance === null ? '—' : `${r.summary.attendance}%`,
            tone: attStanding === 'low' ? 'bad' : attStanding === 'good' ? 'good' : undefined,
            note: attStanding === 'low' ? `below ${ATTENDANCE_THRESHOLD}%` : undefined,
          },
          {
            label: 'Exam average',
            value: r.summary.examAverage === null ? '—' : `${r.summary.examAverage}%`,
            tone: r.summary.examAverage === null ? undefined : r.summary.examAverage >= 50 ? 'good' : 'bad',
          },
          {
            label: 'Balance owed',
            value: r.summary.balance === null ? '—' : usd(r.summary.balance),
            tone: r.summary.balance === null ? undefined : r.summary.balance > 0 ? 'warn' : 'good',
          },
          { label: 'Certificates', value: String(r.certificates.filter((c) => c.status === 'issued').length) },
        ]}
      />

      <div className="rpt-grid">
        <ChartCard title="Personal details">
          <dl className="rpt-facts">
            <div><dt>Gender</dt><dd>{title(a?.gender ?? '')}</dd></div>
            <div><dt>Date of birth</dt><dd>{a?.dateOfBirth ? formatCalendarDate(a.dateOfBirth) : r.student.dateOfBirth || '—'}</dd></div>
            <div><dt>Nationality</dt><dd>{a?.nationality || '—'}</dd></div>
            <div><dt>Address</dt><dd>{[a?.city, a?.stateRegion, a?.country].filter(Boolean).join(', ') || r.student.location || '—'}</dd></div>
            <div><dt>Guardian</dt><dd>{a?.guardian.fullName ? `${a.guardian.fullName} (${a.guardian.relationship || 'guardian'}) · ${a.guardian.phone}` : '—'}</dd></div>
            <div><dt>Emergency contact</dt><dd>{a?.emergency.fullName ? `${a.emergency.fullName} · ${a.emergency.phone}` : '—'}</dd></div>
            <div><dt>Previous school</dt><dd>{a?.education.previousSchool || '—'}</dd></div>
            <div><dt>Admitted</dt><dd>{a?.admissionDate ? formatCalendarDate(a.admissionDate) : '—'}{a?.admissionType ? ` · ${title(a.admissionType)}` : ''}</dd></div>
          </dl>
        </ChartCard>
        <ChartCard
          title="Programs & semesters"
          empty={!p?.enrollmentHistory.length}
          table={{
            columns: ['Program', 'Year', 'Semester', 'Status', 'Since'],
            rows: (p?.enrollmentHistory ?? []).map((e) => [e.programCode, e.academicYear, e.semester, e.status, e.date]),
          }}
        >
          <DataTable
            columns={['Program', 'Year — semester', 'Status', 'Since']}
            rows={(p?.enrollmentHistory ?? []).map((e) => [
              e.programCode,
              [e.academicYear, e.semester].filter(Boolean).join(' — ') || '—',
              title(e.status) + (e.isCurrent ? ' (current)' : ''),
              e.date ? formatCalendarDate(e.date.slice(0, 10)) : '—',
            ])}
          />
        </ChartCard>
      </div>

      <div className="rpt-grid">
        <ChartCard
          title="Attendance per course"
          subtitle={`Late counts as present; excused not counted. Below ${ATTENDANCE_THRESHOLD}% is a warning.`}
          empty={!r.attendance.length}
          table={{
            columns: ['Course', 'Sessions', 'Present', 'Late', 'Absent', 'Excused', 'Not marked', 'Attendance %'],
            rows: r.attendance.map((x) => [`${x.code} · ${x.title}`, x.held, x.present, x.late, x.absent, x.excused, x.unmarked, x.percent ?? '']),
          }}
        >
          <BarList data={r.attendance.filter((x) => x.percent !== null).map((x) => ({ label: x.code, value: x.percent ?? 0, hint: `${x.absent} absent` }))} unit="%" max={100} />
          {r.attendance.some((x) => x.percent === null) ? <p className="settings-hint">Courses without marked classes are not shown in the chart.</p> : null}
        </ChartCard>
        <ChartCard
          title="Exam results"
          empty={!r.exams.length}
          table={{
            columns: ['Course', 'Exam', 'Date', 'Score', 'Out of', '%', 'Grade', 'Status'],
            rows: r.exams.map((e) => [e.course, e.title, e.date, e.score ?? '', e.maxScore, e.percent ?? '', e.grade, e.status]),
          }}
        >
          <DataTable
            columns={['Exam', 'Score', 'Grade', 'Status']}
            rows={r.exams.map((e) => [
              `${e.course} · ${e.title}`,
              e.score === null ? '—' : `${e.score}/${e.maxScore} (${e.percent}%)`,
              e.grade || '—',
              e.status,
            ])}
          />
        </ChartCard>
      </div>

      <div className="rpt-grid">
        <ChartCard
          title="Fees"
          subtitle={st ? `Billed ${usd(st.totals.billed)} · paid ${usd(st.totals.paid)}` : undefined}
          empty={!st || !st.invoices.length}
          table={
            st
              ? {
                  columns: ['Invoice', 'For', 'Amount', 'Paid', 'Balance', 'Due', 'Status'],
                  rows: st.invoices.map((i) => [i.number, i.description, i.amount, i.paid, i.balance, i.dueDate ?? '', i.status]),
                }
              : undefined
          }
        >
          {st ? (
            <>
              <Donut
                data={[
                  { label: 'Paid', value: st.totals.paid },
                  { label: 'Still owed', value: st.totals.balance },
                  ...(st.totals.discounts ? [{ label: 'Scholarship / discount', value: st.totals.discounts }] : []),
                ]}
                unit="usd"
                centerLabel="billed + discount"
              />
              {st.totals.overdue > 0 ? (
                <p className="rpt-warning">
                  <AlertTriangle aria-hidden /> {usd(st.totals.overdue)} is overdue.
                </p>
              ) : null}
            </>
          ) : null}
        </ChartCard>
        <ChartCard
          title="Payments"
          empty={!st || !st.payments.length}
          table={
            st
              ? {
                  columns: ['Date', 'Reference', 'Invoice', 'Method', 'Amount', 'Status', 'Receipt'],
                  rows: st.payments.map((pmt) => [pmt.recordedAt, pmt.reference, pmt.invoiceNumber, pmt.method, pmt.amount, pmt.status, pmt.receiptNumber ?? '']),
                }
              : undefined
          }
        >
          <DataTable
            columns={['Date', 'Method', 'Amount', 'Status']}
            rows={(st?.payments ?? []).map((pmt) => [
              pmt.recordedAt ? formatInstantInEat(pmt.recordedAt) : '—',
              title(pmt.method),
              usd(pmt.amount),
              title(pmt.status),
            ])}
          />
        </ChartCard>
      </div>

      <div className="rpt-grid">
        <ChartCard
          title="Courses"
          empty={!r.courses.length}
          table={{ columns: ['Code', 'Course', 'Semester', 'Status'], rows: r.courses.map((c) => [c.code, c.title, c.semester, c.status]) }}
        >
          <DataTable columns={['Course', 'Semester', 'Status']} rows={r.courses.map((c) => [`${c.code} · ${c.title}`, c.semester, title(c.status)])} />
        </ChartCard>
        <ChartCard
          title="Assignments"
          empty={!r.assignments.length}
          table={{
            columns: ['Course', 'Assignment', 'Submitted', 'Score', 'Out of', 'Status'],
            rows: r.assignments.map((x) => [x.course, x.title, x.submittedAt, x.score ?? '', x.maxScore, x.status]),
          }}
        >
          <DataTable
            columns={['Assignment', 'Submitted', 'Score', 'Status']}
            rows={r.assignments.map((x) => [
              `${x.course} · ${x.title}`,
              x.submittedAt ? formatInstantInEat(x.submittedAt) : '—',
              x.score === null ? '—' : `${x.score}/${x.maxScore}`,
              title(x.status),
            ])}
          />
        </ChartCard>
      </div>

      <ChartCard title="Certificates" empty={!r.certificates.length}>
        <ul className="rpt-certs">
          {r.certificates.map((c) => (
            <li key={c.id} className={c.status === 'revoked' ? 'is-revoked' : undefined}>
              {c.status === 'issued' ? <CheckCircle2 aria-hidden /> : <AlertTriangle aria-hidden />}
              <span>
                <strong>{c.number}</strong> · {c.programName}
                <small>
                  {c.status === 'issued' ? `Issued ${formatLongDate(c.issuedDate)}` : `Revoked${c.revocationReason ? `: ${c.revocationReason}` : ''}`}
                </small>
              </span>
            </li>
          ))}
        </ul>
      </ChartCard>
    </section>
  )
}
