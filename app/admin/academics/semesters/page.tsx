import type { Metadata } from "next"
import { Suspense } from "react"

import { AdminSemesters } from "@/components/admin/academic/semesters-list"
import { AdminManagedListSkeleton } from "@/components/shared/skeletons"
import { listAdminSemesters } from "@/lib/admin/academic"

export const metadata: Metadata = { title: "Semesters" }

async function AdminSemestersLoader() {
  const result = await listAdminSemesters()
  if (!result.ok) {
    return <AdminSemesters semesters={[]} years={[]} loadError={result.message} />
  }
  return <AdminSemesters semesters={result.semesters} years={result.years} />
}

export default function Page() {
  return (
    <Suspense fallback={<AdminManagedListSkeleton kind="semesters" />}>
      <AdminSemestersLoader />
    </Suspense>
  )
}
