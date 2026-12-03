import type { ReactNode } from 'react'

import { SettingsNav } from '@/components/admin/settings/settings-nav'
import { PageHeader } from '@/components/shared/page-header'
import { getPortalSession } from '@/lib/auth/access'

export default async function SettingsLayout({ children }: { children: ReactNode }) {
  const session = await getPortalSession()
  return (
    <section className="dashboard-content settings-page">
      <PageHeader
        className="admin-page-header"
        eyebrow="Administration"
        title="Settings"
        description="College-wide information used across the platform. Changes apply immediately and are recorded with your name."
      />
      <div className="settings-layout">
        <SettingsNav permissions={session?.adminPermissions} />
        <div className="settings-main">{children}</div>
      </div>
    </section>
  )
}
