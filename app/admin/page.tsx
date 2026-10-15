import { AdminDashboard } from '@/components/admin/dashboard'
import { getPortalSession } from '@/lib/auth/access'

export default async function Page() {
  const session = await getPortalSession()
  const greetingName = session?.displayName.split(/\s+/)[0] || 'there'
  return <AdminDashboard greetingName={greetingName} />
}
