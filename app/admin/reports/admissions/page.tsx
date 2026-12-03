import type { Metadata } from 'next'

import { BarList, ChartCard, ColumnChart, Donut, KpiTiles } from '@/components/reports/charts'
import { ReportHeader } from '@/components/reports/report-header'
import { Notice } from '@/components/shared/notice'
import { loadAdmissionsReport, monthLabel } from '@/lib/admin/reports/insights'

export const metadata: Metadata = { title: 'Admissions report' }
export const dynamic = 'force-dynamic'

export default async function Page() {
  const result = await loadAdmissionsReport()
  if (!result.ok) {
    return (
      <section className="dashboard-content rpt-page">
        <ReportHeader eyebrow="Reports" title="Admissions" description="" />
        <Notice tone="error">{result.message}</Notice>
      </section>
    )
  }
  const d = result.data
  const registered = d.byStatus.find((x) => x.label === 'Registered')?.value ?? 0
  return (
    <section className="dashboard-content rpt-page">
      <ReportHeader eyebrow="Reports" title="Admissions" description="Students registered through the admission form." />
      <KpiTiles
        items={[
          { label: 'Admission records', value: String(d.total) },
          { label: 'Registered', value: String(registered) },
          { label: 'Last 12 months', value: String(d.byMonth.reduce((t, m) => t + (m.values.count ?? 0), 0)) },
        ]}
      />
      <div className="rpt-grid">
        <ChartCard
          title="Registrations per month"
          subtitle="Admission date, last 12 months"
          table={{ columns: ['Month', 'Registrations'], rows: d.byMonth.map((m) => [m.label, m.values.count ?? 0]) }}
        >
          <ColumnChart points={d.byMonth.map((m) => ({ label: monthLabel(m.label), values: m.values }))} series={[{ key: 'count', label: 'Registrations' }]} />
        </ChartCard>
        <ChartCard title="By program" empty={!d.byProgram.length} table={{ columns: ['Program', 'Registrations'], rows: d.byProgram.map((x) => [x.label, x.value]) }}>
          <BarList data={d.byProgram} />
        </ChartCard>
      </div>
      <div className="rpt-grid">
        <ChartCard title="Status" empty={!d.byStatus.length} table={{ columns: ['Status', 'Records'], rows: d.byStatus.map((x) => [x.label, x.value]) }}>
          <Donut data={d.byStatus.slice(0, 6)} centerLabel="records" />
        </ChartCard>
        <ChartCard title="New or transfer" empty={!d.byType.length} table={{ columns: ['Type', 'Records'], rows: d.byType.map((x) => [x.label, x.value]) }}>
          <Donut data={d.byType.slice(0, 6)} centerLabel="records" />
        </ChartCard>
      </div>
    </section>
  )
}
