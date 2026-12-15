import type { Metadata } from "next"
import { notFound } from "next/navigation"
import { Suspense } from "react"

import { ProgramCurriculum } from "@/components/admin/courses/program-curriculum"
import { Notice } from "@/components/shared/notice"
import { AdminProgramDetailSkeleton } from "@/components/shared/skeletons"
import { EMPTY_COURSE_FORM_OPTIONS, listAdminCourses, loadCourseFormOptions } from "@/lib/admin/courses"
import { getProgramCurriculum } from "@/lib/admin/curriculum"

type Props = { params: Promise<{ programCode: string }> }

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { programCode } = await params
  const result = await getProgramCurriculum(decodeURIComponent(programCode))
  return { title: result.ok ? `${result.program.name} curriculum` : "Curriculum" }
}

async function CurriculumLoader({ programCode }: { programCode: string }) {
  const [result, coursesResult, optionsResult] = await Promise.all([
    getProgramCurriculum(programCode),
    listAdminCourses(),
    loadCourseFormOptions(),
  ])

  if (!result.ok) {
    if ("notFound" in result) notFound()
    return (
      <section className="dashboard-content">
        <Notice tone="error">{result.message}</Notice>
      </section>
    )
  }

  return (
    <ProgramCurriculum
      program={result.program}
      items={result.items}
      catalog={result.catalog}
      calendar={result.calendar}
      courses={coursesResult.ok ? coursesResult.courses : []}
      options={optionsResult.ok ? optionsResult.options : EMPTY_COURSE_FORM_OPTIONS}
    />
  )
}

export default async function Page({ params }: Props) {
  const { programCode } = await params
  return (
    <Suspense fallback={<AdminProgramDetailSkeleton />}>
      <CurriculumLoader programCode={decodeURIComponent(programCode)} />
    </Suspense>
  )
}
