import type { Metadata } from 'next'
import { Suspense } from 'react'

import { StudentCourseLearning } from '@/components/student/courses/course-learning'
import { StudentCourseLearnSkeleton } from '@/components/shared/skeletons'
import { createClient } from '@/lib/supabase/server'
import { getStudentCourseByCode } from '@/lib/student/learning'
import type { StudentLessonProgress } from '@/types'

type Props = { params: Promise<{ courseCode: string }> }

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { courseCode } = await params
  const result = await getStudentCourseByCode(courseCode)
  if (result.ok) return { title: result.outline.course.title }
  return { title: 'Course' }
}

async function loadProgressMap(
  lessonIds: string[],
): Promise<Map<string, StudentLessonProgress>> {
  const map = new Map<string, StudentLessonProgress>()
  if (!lessonIds.length) return map
  try {
    const supabase = await createClient()
    const { data, error } = await supabase
      .from('lesson_progress')
      .select('lesson_id, status, progress_percent, last_accessed_at, completed_at')
      .in('lesson_id', lessonIds)
    if (error || !data) return map
    for (const row of data) {
      const lessonId = String(row.lesson_id ?? '')
      if (!lessonId) continue
      const statusRaw = String(row.status ?? 'not_started')
      map.set(lessonId, {
        lessonId,
        status:
          statusRaw === 'completed' || statusRaw === 'in_progress'
            ? statusRaw
            : 'not_started',
        progressPercent: Number(row.progress_percent ?? 0),
        lastAccessedAt:
          row.last_accessed_at == null ? null : String(row.last_accessed_at),
        completedAt: row.completed_at == null ? null : String(row.completed_at),
      })
    }
  } catch {
    return map
  }
  return map
}

async function StudentCourseLoader({ courseCode }: { courseCode: string }) {
  const result = await getStudentCourseByCode(courseCode)
  if (!result.ok) {
    const message =
      'message' in result
        ? result.message
        : 'You are not enrolled in this course offering yet.'
    return <StudentCourseLearning emptyMessage={message} />
  }

  const progressByLesson = await loadProgressMap(
    result.outline.lessonNav.map((item) => item.id),
  )

  return (
    <StudentCourseLearning
      outline={result.outline}
      progressByLesson={progressByLesson}
    />
  )
}

export default async function Page({ params }: Props) {
  const { courseCode } = await params
  return (
    <Suspense
      fallback={
        <StudentCourseLearnSkeleton
          title="Course"
          description="Loading course content…"
        />
      }
    >
      <StudentCourseLoader courseCode={courseCode} />
    </Suspense>
  )
}
