import type { Metadata } from "next"
import { Suspense } from "react"

import { RegistrationDrafts } from "@/components/admin/students/registration-drafts"
import { AdminStudents } from "@/components/admin/students/students-list"
import { AdminManagedListSkeleton } from "@/components/shared/skeletons"
import { listAdminStudents } from "@/lib/admin/identity"
import { DRAFTS_PREVIEW_LIMIT } from "@/lib/admin/student-registration/draft-types"
import { listAdmissionDrafts } from "@/lib/admin/student-registration/drafts"

export const metadata: Metadata = { title: "Students" }

type Props = { searchParams: Promise<{ deleted?: string }> }

/** Only accept an account-number shape, so the query string can't inject arbitrary text. */
function deletedFrom(value: string | undefined): string | undefined {
  return value && /^[A-Z]{3}-\d{4}-\d{1,6}$/.test(value) ? value : undefined
}

async function AdminStudentsLoader({ deletedNumber }: { deletedNumber?: string }) {
  const [result, draftsResult] = await Promise.all([
    listAdminStudents(),
    // Only the latest few here; the full list lives at /admin/students/drafts.
    listAdmissionDrafts({ pageSize: DRAFTS_PREVIEW_LIMIT }),
  ])
  const draftsPanel = (
    <RegistrationDrafts
      drafts={draftsResult.ok ? draftsResult.drafts : []}
      allCount={draftsResult.ok ? draftsResult.allCount : 0}
      staleCount={draftsResult.ok ? draftsResult.staleCount : 0}
      loadError={draftsResult.ok ? null : draftsResult.message}
    />
  )
  if (!result.ok) {
    return <AdminStudents students={[]} loadError={result.message} draftsPanel={draftsPanel} deletedNumber={deletedNumber} />
  }
  return <AdminStudents students={result.students} draftsPanel={draftsPanel} deletedNumber={deletedNumber} />
}

export default async function Page({ searchParams }: Props) {
  const deletedNumber = deletedFrom((await searchParams).deleted)
  return (
    <Suspense fallback={<AdminManagedListSkeleton kind="students" />}>
      <AdminStudentsLoader deletedNumber={deletedNumber} />
    </Suspense>
  )
}
