import type { Metadata } from 'next'

import { SettingsCard } from '@/components/admin/settings/settings-card'
import { StaffManager } from '@/components/admin/settings/staff-manager'
import { Notice } from '@/components/shared/notice'
import { allows } from '@/lib/admin/permissions'
import { listStaffAndRoles } from '@/lib/admin/staff'
import { getPortalSession } from '@/lib/auth/access'

export const metadata: Metadata = { title: 'Settings · Staff' }
export const dynamic = 'force-dynamic'

export default async function Page() {
  const [session, result] = await Promise.all([getPortalSession(), listStaffAndRoles()])
  return (
    <SettingsCard
      title="Staff"
      description="People who can sign in to the admin portal, and the role each one has. Only a Super Admin can add, change or remove staff."
    >
      {result.ok ? (
        <StaffManager
          staff={result.staff}
          roles={result.roles}
          currentUserId={session?.userId ?? ''}
          canManage={allows(session?.adminPermissions?.users, 'manage')}
        />
      ) : (
        <Notice tone="error">{result.message}</Notice>
      )}
    </SettingsCard>
  )
}
