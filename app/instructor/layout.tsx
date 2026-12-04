import type { Metadata } from 'next'
import type { ReactNode } from 'react'

import { PortalShell } from '@/components/layout/portal-shell'
import { requirePortal } from '@/lib/auth/access'
import { getWebsiteUrl } from '@/lib/settings/website'

export const metadata: Metadata = {
  title: { template: '%s | Instructor Portal | PPC', default: 'Instructor Portal' },
  description: 'Manage your PPC courses, assignments, live classes and students.',
}

export default async function InstructorLayout({ children }: { children: ReactNode }) {
  const session = await requirePortal('instructor')
  const websiteUrl = await getWebsiteUrl()
  return (
    <PortalShell
      websiteUrl={websiteUrl}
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
