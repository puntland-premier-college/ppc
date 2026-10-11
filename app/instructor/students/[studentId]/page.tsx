import type { Metadata } from 'next'
import { notFound } from 'next/navigation'

import { InstructorStudentDetails } from '@/components/instructor/students/student-details'
import { resolveRosterStudent } from '@/data/resolve'
import { getRosterStudent, rosterStudents } from '@/data/students'

type Props = { params: Promise<{ studentId: string }> }

export function generateStaticParams() {
  return rosterStudents.map((item) => ({ studentId: item.id }))
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { studentId } = await params
  const student = getRosterStudent(studentId)
  return { title: student ? resolveRosterStudent(student).name : 'Not found' }
}

export default async function Page({ params }: Props) {
  const { studentId } = await params
  const student = getRosterStudent(studentId)
  if (!student) notFound()
  return <InstructorStudentDetails student={student} />
}
