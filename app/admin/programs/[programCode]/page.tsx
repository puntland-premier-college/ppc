import type { Metadata } from "next"
import { Suspense } from "react"
import { notFound } from "next/navigation"

import { AdminProgramDetails } from "@/components/admin/programs/program-details"
import { AdminProgramDetailSkeleton } from "@/components/shared/skeletons"
import { getAdminProgramByCode } from "@/lib/admin/programs"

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
  const result = await getAdminProgramByCode(programCode)
  if (!result.ok) {
    if ("notFound" in result && result.notFound) notFound()
    notFound()
  }
  return (
    <AdminProgramDetails program={result.program} enrollment={result.enrollment} />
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
