import type { Metadata } from 'next'
import type { ReactNode } from 'react'

import { PortalShell } from '@/components/layout/portal-shell'
import { requirePortal } from '@/lib/auth/access'
import { getWebsiteUrl } from '@/lib/settings/website'

export const metadata: Metadata = {
  title: { template: '%s | Student Portal | PPC', default: 'Student Portal' },
  description: 'Your PPC learning dashboard, programs, calendar and results.',
}

export default async function StudentLayout({ children }: { children: ReactNode }) {
  const session = await requirePortal('student')
  const websiteUrl = await getWebsiteUrl()
  return (
    <PortalShell
      websiteUrl={websiteUrl}
      portal="student"
      user={{
        name: session.displayName,
        initials: session.initials,
        href: '/student/profile',
        label: 'Open student profile',
      }}
    >
      {children}
    </PortalShell>
  )
}
