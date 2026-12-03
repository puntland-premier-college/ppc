import type { Metadata } from 'next'

import { SettingsCard } from '@/components/admin/settings/settings-card'
import { allows } from '@/lib/admin/permissions'
import { getPortalSession } from '@/lib/auth/access'
import { CollegeForm } from '@/components/admin/settings/settings-forms'
import { getCollegeSettings, getSettingsMeta } from '@/lib/settings/settings'

export const metadata: Metadata = { title: 'Settings · College details' }
export const dynamic = 'force-dynamic'

export default async function Page() {
  // Only Super Admins hold settings:manage (enforced in the database and role editor).
  const canEdit = allows((await getPortalSession())?.adminPermissions?.settings, 'manage')
  const [college, meta] = await Promise.all([getCollegeSettings(), getSettingsMeta('college')])
  return (
    <SettingsCard
      title="College details"
      description="The college name and contact details shown on receipts, certificates and the public verification page."
      updatedAt={meta.updatedAt}
      updatedByName={meta.updatedByName}
    >
      <CollegeForm initial={college} canEdit={canEdit} />
    </SettingsCard>
  )
}
