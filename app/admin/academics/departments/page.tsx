import type { Metadata } from "next"
import { Suspense } from "react"

import { AdminDepartments } from "@/components/admin/academics/departments-list"
import { AdminManagedListSkeleton } from "@/components/shared/skeletons"
import { listAdminDepartments } from "@/lib/admin/departments"

export const metadata: Metadata = { title: "Departments" }

async function DepartmentsLoader() {
  const result = await listAdminDepartments()
  if (!result.ok) {
    return (
      <AdminDepartments departments={[]} faculties={[]} loadError={result.message} />
    )
  }
  return (
    <AdminDepartments departments={result.departments} faculties={result.faculties} />
  )
}

export default function Page() {
  return (
    <Suspense fallback={<AdminManagedListSkeleton kind="programs" />}>
      <DepartmentsLoader />
    </Suspense>
  )
}
