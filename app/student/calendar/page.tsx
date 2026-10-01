import type { Metadata } from 'next'

import { StudentCalendar } from '@/components/student/calendar'

export const metadata: Metadata = { title: 'Calendar' }

export default function Page() {
  return <StudentCalendar />
}
