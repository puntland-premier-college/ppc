import type { Metadata } from 'next'
import type { ReactNode } from 'react'

import { PortalShell } from '@/components/layout/portal-shell'
import { requirePortal } from '@/lib/auth/access'

export const metadata: Metadata = {
  title: { template: '%s | Instructor Portal | PPC', default: 'Instructor Portal' },
  description: 'Manage your PPC courses, assignments, live classes and students.',
}

export default async function InstructorLayout({ children }: { children: ReactNode }) {
  const session = await requirePortal('instructor')
  return (
    <PortalShell
      portal="instructor"
      className="instructor-shell"
      user={{
        name: session.displayName,
        initials: session.initials,
        href: '/instructor/profile',
        label: 'Open instructor profile',
      }}
    >
      {children}
    </PortalShell>
  )
}
