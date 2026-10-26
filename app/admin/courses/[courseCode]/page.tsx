import type { Metadata } from "next"
import { Suspense } from "react"
import { notFound } from "next/navigation"

import { AdminCourseDetails } from "@/components/admin/courses/course-details"
import { AdminCourseDetailSkeleton } from "@/components/shared/skeletons"
import {
  EMPTY_COURSE_FORM_OPTIONS,
  getAdminCourseByCode,
  loadCourseFormOptions,
} from "@/lib/admin/courses"
import { loadCourseLearningContent } from "@/lib/learning/content"

type Props = { params: Promise<{ courseCode: string }> }

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { courseCode } = await params
  const result = await getAdminCourseByCode(courseCode)
  if (!result.ok || !("course" in result)) {
    return { title: "Not found" }
  }
  return { title: result.course.name }
}

async function AdminCourseDetailsLoader({ courseCode }: { courseCode: string }) {
  const [courseResult, optionsResult] = await Promise.all([
    getAdminCourseByCode(courseCode),
    loadCourseFormOptions(),
  ])

  if (!courseResult.ok) {
    if ("notFound" in courseResult && courseResult.notFound) notFound()
    notFound()
  }

  const options = optionsResult.ok
    ? optionsResult.options
    : EMPTY_COURSE_FORM_OPTIONS

  const contentResult = await loadCourseLearningContent(courseResult.course.id)

  return (
    <AdminCourseDetails
      course={courseResult.course}
      options={options}
      modules={contentResult.ok ? contentResult.modules : []}
      contentError={contentResult.ok ? null : contentResult.message}
    />
  )
}

export default async function Page({ params }: Props) {
  const { courseCode } = await params
  return (
    <Suspense fallback={<AdminCourseDetailSkeleton />}>
      <AdminCourseDetailsLoader courseCode={courseCode} />
    </Suspense>
  )
}
