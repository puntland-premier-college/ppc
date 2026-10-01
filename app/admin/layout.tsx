import type { Metadata } from 'next'
import type { ReactNode } from 'react'

import { PortalShell } from '@/components/layout/portal-shell'

export const metadata: Metadata = {
  title: { template: '%s | Admin Portal | PPG', default: 'Admin Portal' },
  description: 'Administer PPG students, instructors, programs, courses, enrollment and exams.',
}

export default function AdminLayout({ children }: { children: ReactNode }) {
  return (
    <PortalShell portal="admin" className="admin-shell" user={{ name: 'Admin', initials: 'AM', href: '/admin', label: 'Admin overview' }}>
      {children}
    </PortalShell>
  )
}
