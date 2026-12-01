import type { Metadata } from "next"
import { Suspense } from "react"

import { AdminGlobalAcademicYears } from "@/components/admin/academics/global-academic-years-list"
import { AdminManagedListSkeleton } from "@/components/shared/skeletons"
import { listAdminGlobalAcademicYears } from "@/lib/admin/global-academic-years"

export const metadata: Metadata = { title: "Academic Years" }

async function GlobalYearsLoader() {
  const result = await listAdminGlobalAcademicYears()
  if (!result.ok) {
    return (
      <AdminGlobalAcademicYears years={[]} activeLabel={null} loadError={result.message} />
    )
  }
  return (
    <AdminGlobalAcademicYears years={result.years} activeLabel={result.activeLabel} />
  )
}

export default function Page() {
  return (
    <Suspense fallback={<AdminManagedListSkeleton kind="academic-years" />}>
      <GlobalYearsLoader />
    </Suspense>
  )
}
