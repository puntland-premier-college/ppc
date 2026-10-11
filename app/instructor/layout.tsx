import type { Metadata } from 'next'
import type { ReactNode } from 'react'

import { PortalShell } from '@/components/layout/portal-shell'
import { currentInstructor } from '@/data/instructors'

export const metadata: Metadata = {
  title: { template: '%s | Instructor Portal | PPC', default: 'Instructor Portal' },
  description: 'Manage your PPC courses, assignments, live classes and students.',
}

export default function InstructorLayout({ children }: { children: ReactNode }) {
  return (
    <PortalShell
      portal="instructor"
      className="instructor-shell"
      user={{
        name: currentInstructor.name,
        initials: currentInstructor.initials,
        href: '/instructor/profile',
        label: 'Open instructor profile',
      }}
    >
      {children}
    </PortalShell>
  )
}
