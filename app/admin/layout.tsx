import type { Metadata } from 'next'
import type { ReactNode } from 'react'

import { PortalShell } from '@/components/layout/portal-shell'
import { requirePortal } from '@/lib/auth/access'
import { getWebsiteUrl } from '@/lib/settings/website'

export const metadata: Metadata = {
  title: { template: '%s | Admin Portal | PPC', default: 'Admin Portal' },
  description: 'Administer PPC students, instructors, programs, courses, enrollment and exams.',
}

export default async function AdminLayout({ children }: { children: ReactNode }) {
  const session = await requirePortal('admin')
  const websiteUrl = await getWebsiteUrl()
  return (
    <PortalShell
      websiteUrl={websiteUrl}
      portal="admin"
      className="admin-shell"
      user={{ name: session.displayName, initials: session.initials, href: '/admin', label: 'Admin overview' }}
      adminPermissions={session.adminPermissions}
    >
      {children}
    </PortalShell>
  )
}
