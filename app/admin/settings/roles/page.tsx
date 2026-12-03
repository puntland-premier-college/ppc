import type { Metadata } from 'next'

import { RolesManager } from '@/components/admin/settings/roles-manager'
import { SettingsCard } from '@/components/admin/settings/settings-card'
import { Notice } from '@/components/shared/notice'
import { allows } from '@/lib/admin/permissions'
import { listStaffAndRoles } from '@/lib/admin/staff'
import { getPortalSession } from '@/lib/auth/access'

export const metadata: Metadata = { title: 'Settings · Roles' }
export const dynamic = 'force-dynamic'

export default async function Page() {
  const [session, result] = await Promise.all([getPortalSession(), listStaffAndRoles()])
  return (
    <SettingsCard
      title="Roles"
      description="What each role can see and change. With “View only” a person can open a section, but any change they try is refused."
    >
      {result.ok ? (
        <RolesManager roles={result.roles} canManage={allows(session?.adminPermissions?.users, 'manage')} />
      ) : (
        <Notice tone="error">{result.message}</Notice>
      )}
    </SettingsCard>
  )
}
