import type { Metadata } from 'next'
import Link from 'next/link'

import { BarList, ChartCard, ColumnChart, Donut, KpiTiles } from '@/components/reports/charts'
import { ReportHeader } from '@/components/reports/report-header'
import { Notice } from '@/components/shared/notice'
import { loadStudentsReport, monthLabel } from '@/lib/admin/reports/insights'

export const metadata: Metadata = { title: 'Students report' }
export const dynamic = 'force-dynamic'

export default async function Page() {
  const result = await loadStudentsReport()
  if (!result.ok) {
    return (
      <section className="dashboard-content rpt-page">
        <ReportHeader eyebrow="Reports" title="Students" description="" />
        <Notice tone="error">{result.message}</Notice>
      </section>
    )
  }
  const d = result.data
  const active = d.byStatus.find((x) => x.label === 'Active')?.value ?? 0
  const newThisYear = d.newByMonth.reduce((t, m) => t + (m.values.count ?? 0), 0)
  return (
    <section className="dashboard-content rpt-page">
      <ReportHeader
        eyebrow="Reports"
        title="Students"
        description="Who studies at the college: by program, status, gender and level."
        actions={
          <Link className="outline-button" href="/admin/reports/student">
            Find one student
          </Link>
        }
      />
      <KpiTiles
        items={[
          { label: 'Students', value: String(d.total), note: 'not archived' },
          { label: 'Active', value: String(active) },
          { label: 'New in last 12 months', value: String(newThisYear) },
          { label: 'Programs', value: String(d.byProgram.filter((p) => p.label !== 'No program').length) },
        ]}
      />
      <div className="rpt-grid">
        <ChartCard
          title="Students per program"
          subtitle="Based on each student’s latest enrollment"
          empty={!d.byProgram.length}
          table={{ columns: ['Program', 'Students'], rows: d.byProgram.map((p) => [p.label, p.value]) }}
        >
          <BarList data={d.byProgram} />
        </ChartCard>
        <ChartCard
          title="New students per month"
          subtitle="Admission date, last 12 months"
          table={{ columns: ['Month', 'New students'], rows: d.newByMonth.map((m) => [m.label, m.values.count ?? 0]) }}
        >
          <ColumnChart
            points={d.newByMonth.map((m) => ({ label: monthLabel(m.label), values: m.values }))}
            series={[{ key: 'count', label: 'New students' }]}
          />
        </ChartCard>
      </div>
      <div className="rpt-grid is-3">
        <ChartCard title="Account status" empty={!d.byStatus.length} table={{ columns: ['Status', 'Students'], rows: d.byStatus.map((x) => [x.label, x.value]) }}>
          <Donut data={d.byStatus.slice(0, 6)} centerLabel="students" />
        </ChartCard>
        <ChartCard title="Gender" empty={!d.byGender.length} table={{ columns: ['Gender', 'Students'], rows: d.byGender.map((x) => [x.label, x.value]) }}>
          <Donut data={d.byGender.slice(0, 6)} centerLabel="students" />
        </ChartCard>
        <ChartCard title="Study level" empty={!d.byLevel.length} table={{ columns: ['Level', 'Students'], rows: d.byLevel.map((x) => [x.label, x.value]) }}>
          <Donut data={d.byLevel.slice(0, 6)} centerLabel="students" />
        </ChartCard>
      </div>
      <p className="settings-hint">
        More detail: <Link className="text-link" href="/admin/reports/program-enrollment-census">enrollment census</Link> ·{' '}
        <Link className="text-link" href="/admin/reports/enrollment-activity">enrollment activity by month</Link>
      </p>
    </section>
  )
}
