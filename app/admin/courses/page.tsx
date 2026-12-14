import type { Metadata } from "next"
import { Suspense } from "react"

import { CoursesProgramsLanding } from "@/components/admin/courses/programs-landing"
import { AdminManagedListSkeleton } from "@/components/shared/skeletons"
import { EMPTY_COURSE_FORM_OPTIONS, loadCourseFormOptions } from "@/lib/admin/courses"
import { listCurriculumPrograms } from "@/lib/admin/curriculum"

export const metadata: Metadata = { title: "Courses" }

async function CoursesLandingLoader() {
  const [programsResult, optionsResult] = await Promise.all([
    listCurriculumPrograms(),
    loadCourseFormOptions(),
  ])
  const options = optionsResult.ok ? optionsResult.options : EMPTY_COURSE_FORM_OPTIONS

  if (!programsResult.ok) {
    return (
      <CoursesProgramsLanding
        programs={[]}
        totals={{ programs: 0, courses: 0, credits: 0 }}
        faculties={[]}
        departments={[]}
        options={options}
        loadError={programsResult.message}
      />
    )
  }

  return (
    <CoursesProgramsLanding
      programs={programsResult.programs}
      totals={programsResult.totals}
      faculties={programsResult.faculties}
      departments={programsResult.departments}
      options={options}
    />
  )
}

export default function Page() {
  return (
    <Suspense fallback={<AdminManagedListSkeleton kind="courses" />}>
      <CoursesLandingLoader />
    </Suspense>
  )
}
