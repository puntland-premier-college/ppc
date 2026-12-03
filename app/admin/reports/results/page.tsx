import type { Metadata } from 'next'

import { BarList, ChartCard, DataTable, KpiTiles } from '@/components/reports/charts'
import { ReportHeader } from '@/components/reports/report-header'
import { Notice } from '@/components/shared/notice'
import { loadResultsReport } from '@/lib/admin/reports/insights'
import { formatCalendarDate } from '@/lib/timezone/somalia'

export const metadata: Metadata = { title: 'Exam results report' }
export const dynamic = 'force-dynamic'

export default async function Page() {
  const result = await loadResultsReport()
  if (!result.ok) {
    return (
      <section className="dashboard-content rpt-page">
        <ReportHeader eyebrow="Reports" title="Exam results" description="" />
        <Notice tone="error">{result.message}</Notice>
      </section>
    )
  }
  const d = result.data
  return (
    <section className="dashboard-content rpt-page">
      <ReportHeader eyebrow="Reports" title="Exam results" description="How students did in each exam. Pass mark is 50%." />
      <KpiTiles
        items={[
          { label: 'Exams', value: String(d.exams.length) },
          { label: 'Results recorded', value: String(d.totalResults) },
          { label: 'Average score', value: d.average === null ? '—' : `${d.average}%` },
          {
            label: 'Pass rate',
            value: d.passRate === null ? '—' : `${d.passRate}%`,
            tone: d.passRate === null ? undefined : d.passRate >= 70 ? 'good' : 'warn',
          },
        ]}
      />
      <div className="rpt-grid">
        <ChartCard
          title="How scores are spread"
          subtitle="All exam results, as a percentage of the exam’s maximum"
          empty={!d.totalResults}
          table={{ columns: ['Score band', 'Results'], rows: d.distribution.map((b) => [b.label, b.value]) }}
        >
          <BarList data={d.distribution} />
        </ChartCard>
        <ChartCard
          title="Average per exam"
          empty={!d.exams.some((e) => e.average !== null)}
          table={{ columns: ['Exam', 'Average %'], rows: d.exams.filter((e) => e.average !== null).map((e) => [e.title, e.average ?? 0]) }}
        >
          <BarList data={d.exams.filter((e) => e.average !== null).map((e) => ({ label: e.title, value: e.average ?? 0, hint: e.course }))} unit="%" max={100} />
        </ChartCard>
      </div>
      <ChartCard
        title="All exams"
        empty={!d.exams.length}
        table={{
          columns: ['Exam', 'Course', 'Type', 'Date', 'Status', 'Submitted', 'Published', 'Average %', 'Pass %', 'High %', 'Low %'],
          rows: d.exams.map((e) => [e.title, e.course, e.type, e.date, e.status, e.submitted, e.published, e.average ?? '', e.passRate ?? '', e.highest ?? '', e.lowest ?? '']),
        }}
      >
        <DataTable
          columns={['Exam', 'Course', 'Date', 'Status', 'Submitted', 'Results', 'Average', 'Pass rate']}
          rows={d.exams.map((e) => [
            e.title,
            e.course,
            e.date ? formatCalendarDate(e.date) : '—',
            e.status,
            e.submitted,
            e.published,
            e.average === null ? '—' : `${e.average}%`,
            e.passRate === null ? '—' : `${e.passRate}%`,
          ])}
        />
      </ChartCard>
    </section>
  )
}
