import type { Metadata } from "next"
import { Suspense } from "react"

import { AdminPrograms } from "@/components/admin/programs/programs-list"
import { AdminManagedListSkeleton } from "@/components/shared/skeletons"
import {
  listAdminPrograms,
  listProgramDepartmentOptions,
} from "@/lib/admin/programs"

export const metadata: Metadata = { title: "Programs" }

async function AdminProgramsLoader() {
  const [result, departments] = await Promise.all([
    listAdminPrograms(),
    listProgramDepartmentOptions(),
  ])
  if (!result.ok) {
    return (
      <AdminPrograms
        programs={[]}
        departments={departments}
        loadError={result.message}
        showAcademicsNav
      />
    )
  }
  return (
    <AdminPrograms
      programs={result.programs}
      departments={departments}
      showAcademicsNav
    />
  )
}

export default function Page() {
  return (
    <Suspense fallback={<AdminManagedListSkeleton kind="programs" />}>
      <AdminProgramsLoader />
    </Suspense>
  )
}
