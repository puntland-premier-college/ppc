import { Suspense } from "react"

import { AdminDashboard } from "@/components/admin/dashboard"
import { DashboardSkeleton } from "@/components/shared/skeletons"
import { getPortalSession } from "@/lib/auth/access"
import { loadAdminOverview } from "@/lib/admin/overview"

export const dynamic = "force-dynamic"

async function AdminDashboardLoader() {
  const session = await getPortalSession()
  const greetingName = session?.displayName.split(/\s+/)[0] || "there"
  const overview = await loadAdminOverview()
  return <AdminDashboard greetingName={greetingName} overview={overview} />
}

export default function Page() {
  return (
    <Suspense fallback={<DashboardSkeleton />}>
      <AdminDashboardLoader />
    </Suspense>
  )
}
