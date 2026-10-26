import type { Metadata } from 'next'
import { Suspense } from 'react'

import {
  InstructorProfileSkeleton,
  InstructorProfileView,
} from '@/components/instructor/profile'
import { getInstructorPortalProfile } from '@/lib/instructor/profile'

export const metadata: Metadata = { title: 'My Profile' }
export const dynamic = 'force-dynamic'

async function InstructorProfileLoader() {
  const result = await getInstructorPortalProfile()
  return (
    <InstructorProfileView
      profile={result.ok ? result.profile : null}
      loadError={result.ok ? null : result.message}
    />
  )
}

export default function Page() {
  return (
    <Suspense fallback={<InstructorProfileSkeleton />}>
      <InstructorProfileLoader />
    </Suspense>
  )
}
