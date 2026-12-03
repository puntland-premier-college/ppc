import type { Metadata } from 'next'

import { SettingsCard } from '@/components/admin/settings/settings-card'
import { allows } from '@/lib/admin/permissions'
import { getPortalSession } from '@/lib/auth/access'
import { PaymentsForm } from '@/components/admin/settings/settings-forms'
import { SettingsHistory } from '@/components/admin/settings/settings-history'
import { describePaymentChanges } from '@/lib/settings/schema'
import { getPaymentSettings, getSettingsHistory, getSettingsMeta } from '@/lib/settings/settings'

export const metadata: Metadata = { title: 'Settings · Payment methods' }
export const dynamic = 'force-dynamic'

export default async function Page() {
  // Only Super Admins hold settings:manage (enforced in the database and role editor).
  const canEdit = allows((await getPortalSession())?.adminPermissions?.settings, 'manage')
  const [payments, meta, history] = await Promise.all([
    getPaymentSettings(),
    getSettingsMeta('payments'),
    getSettingsHistory('payments', describePaymentChanges),
  ])
  return (
    <>
    <SettingsCard
      title="Payment methods"
      description="How students pay their fees. Methods that are turned on appear on every student's Finance page under “How to pay”."
      updatedAt={meta.updatedAt}
      updatedByName={meta.updatedByName}
    >
      <PaymentsForm initial={payments} canEdit={canEdit} />
    </SettingsCard>
    <SettingsHistory title="Change history" entries={history} />
    </>
  )
}
