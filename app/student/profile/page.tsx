import type { Metadata } from 'next'

import { StudentProfileView } from '@/components/student/profile'
import { Notice } from '@/components/shared/notice'
import { getStudentOwnProfile } from '@/lib/student/profile'

export const metadata: Metadata = { title: 'My Profile' }
export const dynamic = 'force-dynamic'

export default async function Page() {
  const result = await getStudentOwnProfile()
  if (!result.ok) {
    return (
      <section className="dashboard-content profile-page">
        <Notice tone="error">{result.message}</Notice>
      </section>
    )
  }
  return <StudentProfileView profile={result.profile} />
}
