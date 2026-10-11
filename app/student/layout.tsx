import type { Metadata } from 'next'
import type { ReactNode } from 'react'

import { PortalShell } from '@/components/layout/portal-shell'
import { currentStudent } from '@/data/students'

export const metadata: Metadata = {
  title: { template: '%s | Student Portal | PPC', default: 'Student Portal' },
  description: 'Your PPC learning dashboard, programs, calendar and results.',
}

export default function StudentLayout({ children }: { children: ReactNode }) {
  return (
    <PortalShell portal="student" user={{ name: currentStudent.name, initials: currentStudent.initials }}>
      {children}
    </PortalShell>
  )
}
