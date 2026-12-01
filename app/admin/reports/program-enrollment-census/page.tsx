import type { Metadata } from "next"
import Link from "next/link"

import { ReportFiltersForm } from "@/components/admin/reports/report-filters"
import { CensusTable } from "@/components/admin/reports/report-tables"
import { Notice } from "@/components/shared/notice"
import { PageHeader } from "@/components/shared/page-header"
import { StatGrid } from "@/components/shared/stat-grid"
import { describeReportFilters } from "@/lib/admin/reports/filters"
import { loadCensusReport } from "@/lib/admin/reports/load"

export const metadata: Metadata = { title: "Program Enrollment Census" }

const PATH = "/admin/reports/program-enrollment-census"

type Props = {
  searchParams: Promise<{ [key: string]: string | string[] | undefined }>
}

export default async function Page({ searchParams }: Props) {
  const { filters, context, report, error } = await loadCensusReport(await searchParams)
  const total = report?.total ?? 0

  return (
    <section className="dashboard-content programs-management-page reports-page">
      <Link className="back-course-link" href="/admin/reports">
        ← All reports
      </Link>
      <PageHeader
        className="admin-page-header"
        eyebrow="Reports · Students"
        title="Program Enrollment Census"
        description="Enrollment records by program and status. Counts are enrollment rows, not distinct students."
      />
      <ReportFiltersForm action={PATH} filters={filters} context={context} />
      {error ? <Notice tone="error">{error}</Notice> : null}
      {report ? (
        <>
          <p className="reports-muted reports-scope">{describeReportFilters(filters, context)}</p>
          <StatGrid
            className="student-admin-stats"
            items={[
              { label: "Enrollment records", value: total.toLocaleString("en-US") },
              { label: "Active", value: report.statuses.active.toLocaleString("en-US") },
              { label: "Pending", value: report.statuses.pending.toLocaleString("en-US") },
              {
                label: "Programs with records",
                value: report.programs.filter((row) => row.total > 0).length.toLocaleString("en-US"),
              },
            ]}
          />
          <CensusTable report={report} />
        </>
      ) : null}
    </section>
  )
}
