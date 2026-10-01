import type { Metadata } from 'next'
import { notFound } from 'next/navigation'

import { AdminStudentDetails } from '@/components/admin/students/student-details'
import { getStudent, students } from '@/data/students'

type Props = { params: Promise<{ studentId: string }> }

export function generateStaticParams() {
  return students.map((item) => ({ studentId: item.id }))
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { studentId } = await params
  const student = getStudent(studentId)
  return { title: student ? student.name : 'Not found' }
}

export default async function Page({ params }: Props) {
  const { studentId } = await params
  const student = getStudent(studentId)
  if (!student) notFound()
  return <AdminStudentDetails student={student} />
}
