import type { Metadata } from "next"
import { Suspense } from "react"

import { AdminPrograms } from "@/components/admin/programs/programs-list"
import { AdminManagedListSkeleton } from "@/components/shared/skeletons"
import { listAdminPrograms } from "@/lib/admin/programs"

export const metadata: Metadata = { title: "Programs" }

async function AdminProgramsLoader() {
  const result = await listAdminPrograms()
  if (!result.ok) {
    return <AdminPrograms programs={[]} loadError={result.message} />
  }
  return <AdminPrograms programs={result.programs} />
}

export default function Page() {
  return (
    <Suspense fallback={<AdminManagedListSkeleton kind="programs" />}>
      <AdminProgramsLoader />
    </Suspense>
  )
}
