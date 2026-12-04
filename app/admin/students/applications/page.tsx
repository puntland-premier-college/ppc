import type { Metadata } from "next"

import { ApplicationsList } from "@/components/admin/students/applications/applications-list"
import { APPLICATION_FILTERS, listOnlineApplications, type ApplicationFilter } from "@/lib/admin/online-applications"

export const metadata: Metadata = { title: "Online applications" }
export const dynamic = "force-dynamic"

type Props = { searchParams: Promise<{ status?: string; q?: string }> }

export default async function Page({ searchParams }: Props) {
  const params = await searchParams
  const filter: ApplicationFilter = (APPLICATION_FILTERS as readonly string[]).includes(params.status ?? "")
    ? (params.status as ApplicationFilter)
    : "new"
  const query = params.q ?? ""
  const result = await listOnlineApplications(filter, query)
  return <ApplicationsList filter={filter} query={query} result={result} />
}
