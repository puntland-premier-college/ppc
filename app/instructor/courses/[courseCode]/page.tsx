import type { Metadata } from 'next'
import { notFound } from 'next/navigation'

import { InstructorCourseContent } from '@/components/instructor/courses/course-content'
import { getTeachingCourse, teachingCourses } from '@/data/courses'

type Props = { params: Promise<{ courseCode: string }> }

export function generateStaticParams() {
  return teachingCourses.map((item) => ({ courseCode: item.code }))
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { courseCode } = await params
  const course = getTeachingCourse(courseCode)
  return { title: course ? course.name : 'Not found' }
}

export default async function Page({ params }: Props) {
  const { courseCode } = await params
  const course = getTeachingCourse(courseCode)
  if (!course) notFound()
  return <InstructorCourseContent course={course} />
}
