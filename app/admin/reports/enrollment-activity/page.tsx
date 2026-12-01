import type { Metadata } from "next"
import Link from "next/link"

import { ReportFiltersForm } from "@/components/admin/reports/report-filters"
import { ActivityTable } from "@/components/admin/reports/report-tables"
import { Notice } from "@/components/shared/notice"
import { PageHeader } from "@/components/shared/page-header"
import { StatGrid } from "@/components/shared/stat-grid"
import { describeReportFilters } from "@/lib/admin/reports/filters"
import { loadActivityReport } from "@/lib/admin/reports/load"

export const metadata: Metadata = { title: "Enrollment Activity by Month" }

const PATH = "/admin/reports/enrollment-activity"

type Props = {
  searchParams: Promise<{ [key: string]: string | string[] | undefined }>
}

export default async function Page({ searchParams }: Props) {
  const { filters, context, report, error } = await loadActivityReport(await searchParams)
  const busiest = report?.months.reduce<(typeof report.months)[number] | null>(
    (best, month) => (best === null || month.total > best.total ? month : best),
    null,
  )

  return (
    <section className="dashboard-content programs-management-page reports-page">
      <Link className="back-course-link" href="/admin/reports">
        ← All reports
      </Link>
      <PageHeader
        className="admin-page-header"
        eyebrow="Reports · Students"
        title="Enrollment Activity by Month"
        description="Enrollment records grouped by the calendar month of their enrollment date."
      />
      <ReportFiltersForm action={PATH} filters={filters} context={context} />
      {error ? <Notice tone="error">{error}</Notice> : null}
      {report ? (
        <>
          <p className="reports-muted reports-scope">{describeReportFilters(filters, context)}</p>
          <StatGrid
            className="student-admin-stats"
            items={[
              { label: "Enrollment records", value: report.total.toLocaleString("en-US") },
              { label: "Months shown", value: report.months.length.toLocaleString("en-US") },
              {
                label: "Busiest month",
                value: busiest && busiest.total > 0 ? busiest.label : "—",
                hint: busiest && busiest.total > 0 ? `${busiest.total.toLocaleString("en-US")} records` : undefined,
              },
            ]}
          />
          <ActivityTable report={report} />
          <p className="reports-muted reports-note">{report.groupingNote}</p>
        </>
      ) : null}
    </section>
  )
}
