import type { Metadata } from 'next'
import { notFound } from 'next/navigation'

import { AdminCourseDetails } from '@/components/admin/courses/course-details'
import { getCourse, courses } from '@/data/courses'

type Props = { params: Promise<{ courseCode: string }> }

export function generateStaticParams() {
  return courses.map((item) => ({ courseCode: item.code }))
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { courseCode } = await params
  const course = getCourse(courseCode)
  return { title: course ? course.name : 'Not found' }
}

export default async function Page({ params }: Props) {
  const { courseCode } = await params
  const course = getCourse(courseCode)
  if (!course) notFound()
  return <AdminCourseDetails course={course} />
}
