import type { Metadata } from "next"
import { notFound } from "next/navigation"

import { StudentEditForm } from "@/components/admin/students/student-edit-form"
import { Notice } from "@/components/shared/notice"
import { loadStudentForEdit } from "@/lib/admin/student-edit"

type Props = { params: Promise<{ studentId: string }> }

export const dynamic = "force-dynamic"
export const metadata: Metadata = { title: "Edit student" }

export default async function Page({ params }: Props) {
  const { studentId } = await params
  const result = await loadStudentForEdit(decodeURIComponent(studentId))
  if (!result.ok && "notFound" in result) notFound()
  if (!result.ok) {
    return (
      <section className="dashboard-content">
        <Notice tone="error">{result.message}</Notice>
      </section>
    )
  }
  return <StudentEditForm data={result.data} />
}
