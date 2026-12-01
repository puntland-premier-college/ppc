import type { Metadata } from "next"
import { Suspense } from "react"

import { AdminFaculties } from "@/components/admin/academics/faculties-list"
import { AdminManagedListSkeleton } from "@/components/shared/skeletons"
import { listAdminFaculties } from "@/lib/admin/faculties"

export const metadata: Metadata = { title: "Faculties" }

async function FacultiesLoader() {
  const result = await listAdminFaculties()
  if (!result.ok) {
    return <AdminFaculties faculties={[]} loadError={result.message} />
  }
  return <AdminFaculties faculties={result.faculties} />
}

export default function Page() {
  return (
    <Suspense fallback={<AdminManagedListSkeleton kind="programs" />}>
      <FacultiesLoader />
    </Suspense>
  )
}
