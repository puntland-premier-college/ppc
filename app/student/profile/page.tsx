import type { Metadata } from 'next'

import { StudentProfileView } from '@/components/student/profile'

export const metadata: Metadata = { title: 'My Profile' }

export default function Page() {
  return <StudentProfileView />
}
