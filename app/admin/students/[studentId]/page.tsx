import type { Metadata } from "next"
import { notFound } from "next/navigation"
import { Suspense } from "react"

import { AdminStudentDetails } from "@/components/admin/students/student-details"
import { Notice } from "@/components/shared/notice"
import { AdminIdentityDetailSkeleton } from "@/components/shared/skeletons"
import { getAdminStudentByNumber } from "@/lib/admin/identity"
import { getAdminStudentProfile } from "@/lib/admin/student-profile"
import { getStudentStatement } from "@/lib/finance/statement"

type Props = { params: Promise<{ studentId: string }> }

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { studentId } = await params
  const result = await getAdminStudentByNumber(decodeURIComponent(studentId))
  if (result.ok) return { title: result.student.name }
  return { title: "Student" }
}

async function StudentDetailLoader({ params }: Props) {
  const { studentId } = await params
  const number = decodeURIComponent(studentId)
  const [result, profileResult] = await Promise.all([
    getAdminStudentByNumber(number),
    getAdminStudentProfile(number),
  ])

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

  const userId = profileResult.ok ? profileResult.profile.userId : null
  const statementResult = userId ? await getStudentStatement(userId) : null
  const statement = statementResult?.ok ? statementResult.statement : null
  // Open invoices of this student, shaped for the Record payment form.
  const paymentOptions = {
    invoices: (statement?.invoices ?? [])
      .filter((i) => i.balance > 0 && i.status !== "cancelled" && i.status !== "draft")
      .map((i) => ({
        id: i.id,
        invoiceNumber: i.number,
        studentUserId: userId ?? "",
        studentNumber: result.student.id,
        studentName: result.student.name,
        amount: i.amount,
        amountPaid: i.paid,
        balance: i.balance,
        currency: "USD" as const,
        status: i.status,
        description: i.description,
      })),
  }

  return (
    <AdminStudentDetails
      student={result.student}
      profile={profileResult.ok ? profileResult.profile : null}
      profileError={!profileResult.ok && "message" in profileResult ? profileResult.message : null}
      finance={userId && statement ? { userId, statement, paymentOptions } : null}
      financeError={statementResult && !statementResult.ok ? statementResult.message : null}
    />
  )
}

export default function Page(props: Props) {
  return (
    <Suspense fallback={<AdminIdentityDetailSkeleton kind="student" />}>
      <StudentDetailLoader params={props.params} />
    </Suspense>
  )
}
