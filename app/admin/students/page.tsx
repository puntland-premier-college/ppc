import type { Metadata } from "next"
import { Suspense } from "react"

import { AdminStudents } from "@/components/admin/students/students-list"
import { AdminManagedListSkeleton } from "@/components/shared/skeletons"
import { listAdminStudents } from "@/lib/admin/identity"

export const metadata: Metadata = { title: "Students" }

async function AdminStudentsLoader() {
  const result = await listAdminStudents()
  if (!result.ok) {
    return <AdminStudents students={[]} loadError={result.message} />
  }
  return <AdminStudents students={result.students} />
}

export default function Page() {
  return (
    <Suspense fallback={<AdminManagedListSkeleton kind="students" />}>
      <AdminStudentsLoader />
    </Suspense>
  )
}
