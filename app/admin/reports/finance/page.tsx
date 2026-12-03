import type { Metadata } from 'next'
import Link from 'next/link'

import { BarList, ChartCard, ColumnChart, DataTable, Donut, KpiTiles } from '@/components/reports/charts'
import { ReportHeader } from '@/components/reports/report-header'
import { Notice } from '@/components/shared/notice'
import { loadFinanceReport, monthLabel } from '@/lib/admin/reports/insights'

export const metadata: Metadata = { title: 'Finance report' }
export const dynamic = 'force-dynamic'

const usd = (v: number) => `USD ${v.toLocaleString('en-US', { maximumFractionDigits: 2 })}`

export default async function Page() {
  const result = await loadFinanceReport()
  if (!result.ok) {
    return (
      <section className="dashboard-content rpt-page">
        <ReportHeader eyebrow="Reports" title="Finance" description="" />
        <Notice tone="error">{result.message}</Notice>
      </section>
    )
  }
  const d = result.data
  return (
    <section className="dashboard-content rpt-page">
      <ReportHeader eyebrow="Reports" title="Finance" description="Fees billed to students, money collected, and what is still owed." />
      <KpiTiles
        items={[
          { label: 'Billed', value: usd(d.billed), note: d.discounts ? `after ${usd(d.discounts)} scholarships` : undefined },
          {
            label: 'Collected',
            value: usd(d.collected),
            note: d.collectionRate === null ? undefined : `${d.collectionRate}% of billed`,
            tone: d.collectionRate === null ? undefined : d.collectionRate >= 75 ? 'good' : 'warn',
          },
          { label: 'Still owed', value: usd(d.outstanding), tone: d.outstanding > 0 ? 'warn' : 'good' },
          { label: 'Overdue', value: usd(d.overdue), tone: d.overdue > 0 ? 'bad' : 'good', note: 'past the due date' },
        ]}
      />
      <div className="rpt-grid">
        <ChartCard
          title="Money collected per month"
          subtitle="Successful payments, last 12 months, by payment method"
          empty={!d.methods.length}
          table={{
            columns: ['Month', ...d.methods.map((m) => m.label), 'Total'],
            rows: d.byMonth.map((m) => [
              m.label,
              ...d.methods.map((x) => m.values[x.key] ?? 0),
              d.methods.reduce((t, x) => t + (m.values[x.key] ?? 0), 0),
            ]),
          }}
        >
          <ColumnChart points={d.byMonth.map((m) => ({ label: monthLabel(m.label), values: m.values }))} series={d.methods} unit="usd" />
        </ChartCard>
        <ChartCard
          title="How students pay"
          subtitle="All successful payments"
          empty={!d.byMethod.length}
          table={{ columns: ['Method', 'Amount (USD)'], rows: d.byMethod.map((m) => [m.label, m.value]) }}
        >
          <Donut data={d.byMethod} unit="usd" centerLabel="collected" />
        </ChartCard>
      </div>
      <div className="rpt-grid">
        <ChartCard
          title="Still owed per program"
          empty={!d.byProgram.length}
          table={{
            columns: ['Program', 'Billed', 'Collected', 'Owed'],
            rows: d.byProgram.map((p) => [p.label, p.billed, p.collected, p.outstanding]),
          }}
        >
          <BarList data={d.byProgram.map((p) => ({ label: p.label, value: p.outstanding, hint: `billed ${usd(p.billed)}` }))} unit="usd" />
        </ChartCard>
        <ChartCard title="Invoices by status" empty={!d.byStatus.length} table={{ columns: ['Status', 'Invoices'], rows: d.byStatus.map((x) => [x.label, x.value]) }}>
          <Donut data={d.byStatus.slice(0, 6)} centerLabel="invoices" />
        </ChartCard>
      </div>
      <ChartCard title="Students who owe money" subtitle="Largest balance first. Open a student for their full report." empty={!d.debtors.length}>
        <DataTable
          columns={['Student', 'ID', 'Program', 'Owed (USD)', 'Overdue (USD)']}
          rows={d.debtors.map((x) => [x.name, x.studentNumber, x.program, x.balance, x.overdue])}
        />
        <p className="settings-hint">
          {d.debtors.slice(0, 5).map((x, i) => (
            <span key={x.studentNumber}>
              {i ? ' · ' : ''}
              <Link className="text-link" href={`/admin/reports/student/${encodeURIComponent(x.studentNumber)}`}>
                {x.name}
              </Link>
            </span>
          ))}
        </p>
      </ChartCard>
    </section>
  )
}
