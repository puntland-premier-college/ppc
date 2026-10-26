import type { Metadata } from 'next'
import { Suspense } from 'react'
import { notFound } from 'next/navigation'

import { InstructorCourseContent } from '@/components/instructor/courses/course-content'
import { loadCourseLearningContent } from '@/lib/learning/content'
import { getInstructorCourseByCode } from '@/lib/instructor/courses'

type Props = { params: Promise<{ courseCode: string }> }

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { courseCode } = await params
  const result = await getInstructorCourseByCode(courseCode)
  if (!result.ok || !('course' in result)) {
    return { title: 'Not found' }
  }
  return { title: result.course.name }
}

async function InstructorCourseLoader({ courseCode }: { courseCode: string }) {
  const courseResult = await getInstructorCourseByCode(courseCode)
  if (!courseResult.ok) {
    if ('notFound' in courseResult && courseResult.notFound) notFound()
    notFound()
  }

  const contentResult = await loadCourseLearningContent(courseResult.course.id)

  return (
    <InstructorCourseContent
      course={courseResult.course}
      modules={contentResult.ok ? contentResult.modules : []}
      contentError={contentResult.ok ? null : contentResult.message}
    />
  )
}

export default async function Page({ params }: Props) {
  const { courseCode } = await params
  return (
    <Suspense fallback={<p className="panel-muted">Loading course content…</p>}>
      <InstructorCourseLoader courseCode={courseCode} />
    </Suspense>
  )
}
