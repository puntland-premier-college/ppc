import type { Metadata } from "next"
import Link from "next/link"
import { notFound } from "next/navigation"

import { AcademicsSubNav } from "@/components/admin/academics/academics-subnav"
import { Notice } from "@/components/shared/notice"
import { PageHeader } from "@/components/shared/page-header"
import { StatusBadge } from "@/components/shared/status-badge"
import { getAdminFacultyById } from "@/lib/admin/faculties"

type Props = { params: Promise<{ facultyId: string }> }

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { facultyId } = await params
  const result = await getAdminFacultyById(facultyId)
  if (!result.ok || !("faculty" in result)) return { title: "Faculty" }
  return { title: result.faculty.name }
}

export default async function Page({ params }: Props) {
  const { facultyId } = await params
  const result = await getAdminFacultyById(facultyId)
  if (!result.ok) {
    if ("notFound" in result && result.notFound) notFound()
    const message =
      "message" in result ? result.message : "Faculty could not be loaded."
    return (
      <section className="dashboard-content programs-management-page">
        <PageHeader
          className="admin-page-header"
          eyebrow="Academic administration"
          title="Faculty"
          description="Faculty details"
        />
        <AcademicsSubNav />
        <Notice tone="error">{message}</Notice>
      </section>
    )
  }

  const { faculty, departments } = result

  return (
    <section className="dashboard-content programs-management-page">
      <PageHeader
        className="admin-page-header"
        eyebrow="Academic administration"
        title={faculty.name}
        description={`${faculty.code} · ${departments.length} department${departments.length === 1 ? "" : "s"}`}
      >
        <StatusBadge status={faculty.status} />
      </PageHeader>
      <AcademicsSubNav />
      <p className="panel-muted" style={{ marginBottom: 16 }}>
        {faculty.description || "No description provided."}
      </p>
      <div className="managed-student-table-wrap">
        <table className="managed-student-table">
          <caption className="sr-only">Departments in this faculty</caption>
          <thead>
            <tr>
              <th>Department</th>
              <th>Code</th>
              <th>Status</th>
            </tr>
          </thead>
          <tbody>
            {departments.length ? (
              departments.map((item) => (
                <tr key={item.id}>
                  <td>
                    <strong>{item.name}</strong>
                  </td>
                  <td>{item.code}</td>
                  <td>
                    <StatusBadge status={item.status} />
                  </td>
                </tr>
              ))
            ) : (
              <tr>
                <td colSpan={3}>No departments assigned to this faculty yet.</td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
      <p style={{ marginTop: 16 }}>
        <Link className="text-link" href="/admin/academics/faculties">
          ← Back to faculties
        </Link>
        {" · "}
        <Link className="text-link" href="/admin/academics/departments">
          Manage departments
        </Link>
      </p>
    </section>
  )
}
