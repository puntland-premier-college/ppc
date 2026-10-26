import { PortalContentSkeleton } from "@/components/shared/skeletons"

/** Content-area only — sidebar/top bar stay mounted from the portal layout. */
export default function AdminLoading() {
  return <PortalContentSkeleton title="Admin" description="Loading admin content…" />
}
