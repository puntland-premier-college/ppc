import type { Metadata } from 'next'

import { InstructorDashboard } from '@/components/instructor/dashboard'

export const metadata: Metadata = { title: 'Overview' }
export const dynamic = 'force-dynamic'

export default function Page() {
  return <InstructorDashboard />
}
