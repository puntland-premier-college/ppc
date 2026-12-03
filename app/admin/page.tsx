import { Suspense } from "react"

import { AdminHomeView } from "@/components/admin/home/admin-home"
import { DashboardSkeleton } from "@/components/shared/skeletons"
import { loadAdminHome } from "@/lib/admin/home"
import { getPortalSession } from "@/lib/auth/access"

export const dynamic = "force-dynamic"

async function AdminHomeLoader() {
  const session = await getPortalSession()
  const name = session?.displayName.split(/\s+/)[0] || "there"
  const data = await loadAdminHome()
  return <AdminHomeView name={name} data={data} />
}

export default function Page() {
  return (
    <Suspense fallback={<DashboardSkeleton />}>
      <AdminHomeLoader />
    </Suspense>
  )
}
