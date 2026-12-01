import type { Metadata } from "next"
import { Suspense } from "react"
import { notFound } from "next/navigation"

import { AdminProgramDetails } from "@/components/admin/programs/program-details"
import { AdminProgramDetailSkeleton } from "@/components/shared/skeletons"
import { listProgramCourses } from "@/lib/admin/program-courses"
import {
  getAdminProgramByCode,
  listProgramDepartmentOptions,
} from "@/lib/admin/programs"

type Props = { params: Promise<{ programCode: string }> }

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { programCode } = await params
  const result = await getAdminProgramByCode(programCode)
  if (!result.ok || !("program" in result)) {
    return { title: "Not found" }
  }
  return { title: result.program.name }
}

async function AdminProgramDetailsLoader({ programCode }: { programCode: string }) {
  const [result, departments] = await Promise.all([
    getAdminProgramByCode(programCode),
    listProgramDepartmentOptions(),
  ])
  if (!result.ok) {
    if ("notFound" in result && result.notFound) notFound()
    notFound()
  }

  const curriculumResult = result.program.id
    ? await listProgramCourses(result.program.id)
    : null

  return (
    <AdminProgramDetails
      program={result.program}
      enrollment={result.enrollment}
      departments={departments}
      curriculum={curriculumResult?.ok ? curriculumResult.items : []}
      curriculumCatalog={curriculumResult?.ok ? curriculumResult.catalog : []}
      curriculumUnavailable={
        curriculumResult && !curriculumResult.ok ? curriculumResult.message : null
      }
    />
  )
}

export default async function Page({ params }: Props) {
  const { programCode } = await params
  return (
    <Suspense fallback={<AdminProgramDetailSkeleton />}>
      <AdminProgramDetailsLoader programCode={programCode} />
    </Suspense>
  )
}
