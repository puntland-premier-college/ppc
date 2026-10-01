import type { Metadata } from 'next'

import { InstructorProfileView } from '@/components/instructor/profile'

export const metadata: Metadata = { title: 'My Profile' }

export default function Page() {
  return <InstructorProfileView />
}
