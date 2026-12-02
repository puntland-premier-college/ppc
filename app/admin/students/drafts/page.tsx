import type { Metadata } from "next"

import { DraftsPageView } from "@/components/admin/registration/drafts-page-view"
import { listAdmissionDrafts, parseDraftListQuery } from "@/lib/admin/student-registration/drafts"

export const metadata: Metadata = { title: "Registration Drafts" }

type Props = {
  searchParams: Promise<{ [key: string]: string | string[] | undefined }>
}

export default async function Page({ searchParams }: Props) {
  const query = parseDraftListQuery(await searchParams)
  const result = await listAdmissionDrafts(query)
  return <DraftsPageView kind="student" query={query} result={result} />
}
