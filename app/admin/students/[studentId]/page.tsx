import type { Metadata } from "next"
import { notFound } from "next/navigation"
import { Suspense } from "react"

import { AdminStudentDetails } from "@/components/admin/students/student-details"
import { Notice } from "@/components/shared/notice"
import { AdminIdentityDetailSkeleton } from "@/components/shared/skeletons"
import { getAdminStudentByNumber } from "@/lib/admin/identity"

type Props = { params: Promise<{ studentId: string }> }

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { studentId } = await params
  const result = await getAdminStudentByNumber(decodeURIComponent(studentId))
  if (result.ok) return { title: result.student.name }
  return { title: "Student" }
}

async function StudentDetailLoader({ params }: Props) {
  const { studentId } = await params
  const result = await getAdminStudentByNumber(decodeURIComponent(studentId))

  if (!result.ok && "notFound" in result && result.notFound) {
    notFound()
  }

  if (!result.ok && "message" in result) {
    return (
      <section className="dashboard-content admin-student-details">
        <Notice tone="error">{result.message}</Notice>
      </section>
    )
  }

  if (!result.ok) {
    notFound()
  }

  return <AdminStudentDetails student={result.student} />
}

export default function Page(props: Props) {
  return (
    <Suspense fallback={<AdminIdentityDetailSkeleton kind="student" />}>
      <StudentDetailLoader params={props.params} />
    </Suspense>
  )
}
