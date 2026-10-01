import type { Metadata } from 'next'

import { InstructorLiveClasses } from '@/components/instructor/live-classes/live-classes-list'

export const metadata: Metadata = { title: 'Live Classes' }

export default function Page() {
  return <InstructorLiveClasses />
}
