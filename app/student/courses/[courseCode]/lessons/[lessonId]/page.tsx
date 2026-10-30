import type { Metadata } from 'next'
import { Suspense } from 'react'
import { notFound } from 'next/navigation'

import { StudentLessonPlayer } from '@/components/student/courses/lesson-player'
import { Notice } from '@/components/shared/notice'
import { StudentLearnSkeleton } from '@/components/shared/skeletons'
import { getStudentLessonDetail } from '@/lib/student/learning'
import Link from 'next/link'

type Props = {
  params: Promise<{ courseCode: string; lessonId: string }>
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { courseCode, lessonId } = await params
  const result = await getStudentLessonDetail(courseCode, lessonId)
  if (result.ok) return { title: result.detail.lesson.title }
  return { title: 'Lesson' }
}

async function StudentLessonLoader({
  courseCode,
  lessonId,
}: {
  courseCode: string
  lessonId: string
}) {
  const result = await getStudentLessonDetail(courseCode, lessonId)
  if (!result.ok) {
    if ('notFound' in result && result.notFound) notFound()
    const message =
      'message' in result ? result.message : 'This lesson could not be loaded.'
    return (
      <section className="dashboard-content student-learn">
        <Link
          className="student-learn-back"
          href={`/student/courses/${encodeURIComponent(courseCode)}`}
        >
          ← Back to course
        </Link>
        <Notice tone="error">{message}</Notice>
      </section>
    )
  }

  return <StudentLessonPlayer detail={result.detail} />
}

export default async function Page({ params }: Props) {
  const { courseCode, lessonId } = await params
  return (
    <Suspense
      fallback={
        <StudentLearnSkeleton title="Lesson" description="Loading lesson…" />
      }
    >
      <StudentLessonLoader courseCode={courseCode} lessonId={lessonId} />
    </Suspense>
  )
}
