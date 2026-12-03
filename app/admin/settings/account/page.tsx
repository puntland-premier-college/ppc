import type { Metadata } from 'next'

import { SettingsCard } from '@/components/admin/settings/settings-card'
import { AccountPasswordForm, AccountProfileForm } from '@/components/admin/settings/settings-forms'
import { getPortalSession } from '@/lib/auth/access'
import { createClient } from '@/lib/supabase/server'

export const metadata: Metadata = { title: 'Settings · My account' }
export const dynamic = 'force-dynamic'

export default async function Page() {
  const session = await getPortalSession()
  let fullName = session?.displayName ?? ''
  let phone = ''
  if (session) {
    const supabase = await createClient()
    const { data } = await supabase.from('profiles').select('full_name, phone').eq('id', session.userId).maybeSingle()
    if (data) {
      fullName = data.full_name ? String(data.full_name) : fullName
      phone = data.phone ? String(data.phone) : ''
    }
  }
  return (
    <>
      <SettingsCard title="My profile" description="Your name as other staff see it in the platform.">
        <AccountProfileForm initial={{ fullName, phone, email: session?.email ?? '' }} />
      </SettingsCard>
      <SettingsCard
        title="Password"
        description="Enter your current password, then the new one twice. You stay signed in on this device."
      >
        <AccountPasswordForm />
      </SettingsCard>
    </>
  )
}
