import type { Metadata } from "next"
import { notFound } from "next/navigation"

import { InstructorEditForm } from "@/components/admin/instructors/instructor-edit-form"
import { Notice } from "@/components/shared/notice"
import { loadInstructorForEdit } from "@/lib/admin/instructor-edit"

type Props = { params: Promise<{ instructorId: string }> }

export const dynamic = "force-dynamic"
export const metadata: Metadata = { title: "Edit instructor" }

export default async function Page({ params }: Props) {
  const { instructorId } = await params
  const result = await loadInstructorForEdit(decodeURIComponent(instructorId))
  if (!result.ok && "notFound" in result) notFound()
  if (!result.ok) {
    return (
      <section className="dashboard-content">
        <Notice tone="error">{result.message}</Notice>
      </section>
    )
  }
  return <InstructorEditForm data={result.data} />
}
