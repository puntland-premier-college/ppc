import { redirect } from 'next/navigation'

import { getPortalSession } from '@/lib/auth/access'
import { readPublicSupabaseEnv } from '@/lib/auth/env'
import { landingPath } from '@/lib/auth/roles'

export const dynamic = 'force-dynamic'

/**
 * The portal has no public home page: the college website is a separate project.
 * Signed-in people go to their portal; everyone else goes to sign in.
 */
export default async function Page() {
  const session = readPublicSupabaseEnv().ok ? await getPortalSession() : null
  if (session && session.roles.length) redirect(landingPath(session.roles))
  redirect('/login')
}
