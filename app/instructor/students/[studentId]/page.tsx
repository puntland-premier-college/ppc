import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import { Suspense } from 'react'

import { InstructorStudentDetails } from '@/components/instructor/students/student-details'
import { PortalContentSkeleton } from '@/components/shared/skeletons'
import { getInstructorStudentByNumber } from '@/lib/instructor/students'

type Props = { params: Promise<{ studentId: string }> }

export const dynamic = 'force-dynamic'

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { studentId } = await params
  const result = await getInstructorStudentByNumber(studentId)
  if (result.ok) return { title: result.student.name }
  return { title: 'Student' }
}

async function InstructorStudentDetailsLoader({ studentId }: { studentId: string }) {
  const result = await getInstructorStudentByNumber(studentId)
  if (!result.ok) {
    if ('notFound' in result && result.notFound) notFound()
    return (
      <section className="dashboard-content student-details-page">
        <p className="panel-muted">
          {'message' in result ? result.message : 'Student could not be loaded.'}
        </p>
      </section>
    )
  }
  return <InstructorStudentDetails student={result.student} courses={result.courses} />
}

export default async function Page({ params }: Props) {
  const { studentId } = await params
  return (
    <Suspense
      fallback={
        <PortalContentSkeleton title="Student" description="Loading student record…" />
      }
    >
      <InstructorStudentDetailsLoader studentId={studentId} />
    </Suspense>
  )
}
