import type { Metadata } from "next"
import { Suspense } from "react"

import { AdminInstructors } from "@/components/admin/instructors/instructors-list"
import { AdminManagedListSkeleton } from "@/components/shared/skeletons"
import { listAdminInstructors } from "@/lib/admin/identity"

export const metadata: Metadata = { title: "Instructors" }

async function AdminInstructorsLoader() {
  const result = await listAdminInstructors()
  if (!result.ok) {
    return <AdminInstructors instructors={[]} loadError={result.message} />
  }
  return <AdminInstructors instructors={result.instructors} />
}

export default function Page() {
  return (
    <Suspense fallback={<AdminManagedListSkeleton kind="instructors" />}>
      <AdminInstructorsLoader />
    </Suspense>
  )
}
