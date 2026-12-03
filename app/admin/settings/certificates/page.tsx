import type { Metadata } from 'next'

import { SettingsCard } from '@/components/admin/settings/settings-card'
import { allows } from '@/lib/admin/permissions'
import { getPortalSession } from '@/lib/auth/access'
import { CertificatesForm } from '@/components/admin/settings/settings-forms'
import { getCertificateSettings, getSettingsMeta } from '@/lib/settings/settings'

export const metadata: Metadata = { title: 'Settings · Certificates' }
export const dynamic = 'force-dynamic'

export default async function Page() {
  // Only Super Admins hold settings:manage (enforced in the database and role editor).
  const canEdit = allows((await getPortalSession())?.adminPermissions?.settings, 'manage')
  const [certificates, meta] = await Promise.all([getCertificateSettings(), getSettingsMeta('certificates')])
  return (
    <SettingsCard
      title="Certificates"
      description="Text printed on every certificate. Changes also apply when an existing certificate is printed again."
      updatedAt={meta.updatedAt}
      updatedByName={meta.updatedByName}
    >
      <CertificatesForm initial={certificates} canEdit={canEdit} />
    </SettingsCard>
  )
}
