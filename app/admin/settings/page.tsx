import { redirect } from 'next/navigation'

import { allows } from '@/lib/admin/permissions'
import { getPortalSession } from '@/lib/auth/access'
import { SETTINGS_SECTIONS } from '@/lib/settings/schema'

/** Opens the first settings section this person may see (My account is always allowed). */
export default async function Page() {
  const session = await getPortalSession()
  const permissions = session?.adminPermissions
  const first = SETTINGS_SECTIONS.find(
    (s) => !s.section || !permissions || allows(permissions[s.section], 'view'),
  )
  redirect(`/admin/settings/${first?.slug ?? 'account'}`)
}
