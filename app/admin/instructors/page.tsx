import type { Metadata } from "next"
import { Suspense } from "react"

import { AdminInstructors } from "@/components/admin/instructors/instructors-list"
import { RegistrationDrafts } from "@/components/admin/students/registration-drafts"
import { AdminManagedListSkeleton } from "@/components/shared/skeletons"
import { listAdminInstructors } from "@/lib/admin/identity"
import { listInstructorDrafts } from "@/lib/admin/instructor-registration/drafts"
import { DRAFTS_PREVIEW_LIMIT } from "@/lib/admin/student-registration/draft-types"

export const metadata: Metadata = { title: "Instructors" }

type Props = { searchParams: Promise<{ deleted?: string }> }

/** Only accept an account-number shape, so the query string can't inject arbitrary text. */
function deletedFrom(value: string | undefined): string | undefined {
  return value && /^[A-Z]{3}-\d{4}-\d{1,6}$/.test(value) ? value : undefined
}

async function AdminInstructorsLoader({ deletedNumber }: { deletedNumber?: string }) {
  const [result, draftsResult] = await Promise.all([
    listAdminInstructors(),
    // Only the latest few here; the full list lives at /admin/instructors/drafts.
    listInstructorDrafts({ pageSize: DRAFTS_PREVIEW_LIMIT }),
  ])
  const draftsPanel = (
    <RegistrationDrafts
      kind="instructor"
      drafts={draftsResult.ok ? draftsResult.drafts : []}
      allCount={draftsResult.ok ? draftsResult.allCount : 0}
      staleCount={draftsResult.ok ? draftsResult.staleCount : 0}
      loadError={draftsResult.ok ? null : draftsResult.message}
    />
  )
  if (!result.ok) {
    return <AdminInstructors instructors={[]} loadError={result.message} draftsPanel={draftsPanel} deletedNumber={deletedNumber} />
  }
  return <AdminInstructors instructors={result.instructors} draftsPanel={draftsPanel} deletedNumber={deletedNumber} />
}

export default async function Page({ searchParams }: Props) {
  const deletedNumber = deletedFrom((await searchParams).deleted)
  return (
    <Suspense fallback={<AdminManagedListSkeleton kind="instructors" />}>
      <AdminInstructorsLoader deletedNumber={deletedNumber} />
    </Suspense>
  )
}
