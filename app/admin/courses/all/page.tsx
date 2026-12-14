import type { Metadata } from "next"
import { Suspense } from "react"

import { AdminCourses } from "@/components/admin/courses/courses-list"
import { AdminManagedListSkeleton } from "@/components/shared/skeletons"
import {
  EMPTY_COURSE_FORM_OPTIONS,
  listAdminCourses,
  loadCourseFormOptions,
} from "@/lib/admin/courses"

export const metadata: Metadata = { title: "All courses" }

async function AdminCoursesLoader() {
  const [coursesResult, optionsResult] = await Promise.all([
    listAdminCourses(),
    loadCourseFormOptions(),
  ])

  const options = optionsResult.ok
    ? optionsResult.options
    : EMPTY_COURSE_FORM_OPTIONS

  if (!coursesResult.ok) {
    return (
      <AdminCourses
        courses={[]}
        options={options}
        loadError={coursesResult.message}
      />
    )
  }

  return <AdminCourses courses={coursesResult.courses} options={options} />
}

export default function Page() {
  return (
    <Suspense fallback={<AdminManagedListSkeleton kind="courses" />}>
      <AdminCoursesLoader />
    </Suspense>
  )
}
