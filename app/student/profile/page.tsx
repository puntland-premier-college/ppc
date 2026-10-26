import type { Metadata } from 'next'

import { StudentProfileView } from '@/components/student/profile'
import { getPortalSession } from '@/lib/auth/access'

export const metadata: Metadata = { title: 'My Profile' }

export default async function Page() {
  const session = await getPortalSession()
  return (
    <StudentProfileView
      displayName={session?.displayName}
      email={session?.email}
      initials={session?.initials}
    />
  )
}
