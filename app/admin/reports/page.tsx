import type { Metadata } from "next"
import Link from "next/link"

import { PageHeader } from "@/components/shared/page-header"
import { REPORT_CATEGORIES, reportsForCategory } from "@/lib/admin/reports/catalog"

export const metadata: Metadata = { title: "Reports" }

export default function Page() {
  return (
    <section className="dashboard-content programs-management-page reports-page">
      <PageHeader
        className="admin-page-header"
        eyebrow="Administration"
        title="Reports"
        description="Read-only summaries built from live records. Counts are never estimated or filled in."
      />
      <div className="reports-categories">
        {REPORT_CATEGORIES.map((category) => {
          const reports = reportsForCategory(category.id)
          return (
            <section key={category.id} className="admin-panel reports-category">
              <h2>{category.title}</h2>
              <p className="reports-muted">{category.description}</p>
              <ul className="reports-list">
                {reports.map((report) => (
                  <li key={report.id}>
                    {report.availability === "available" && report.href ? (
                      <Link className="reports-item" href={report.href}>
                        <strong>{report.title}</strong>
                        <span>{report.description}</span>
                      </Link>
                    ) : (
                      <div className="reports-item is-unavailable" aria-disabled="true">
                        <strong>
                          {report.title} <em>Not available yet</em>
                        </strong>
                        <span>{report.description}</span>
                      </div>
                    )}
                  </li>
                ))}
              </ul>
            </section>
          )
        })}
      </div>
    </section>
  )
}
