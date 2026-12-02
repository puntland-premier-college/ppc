import type { Metadata } from "next"

import { DraftsPageView } from "@/components/admin/registration/drafts-page-view"
import { listInstructorDrafts } from "@/lib/admin/instructor-registration/drafts"
import { parseDraftListQuery } from "@/lib/admin/student-registration/drafts"

export const metadata: Metadata = { title: "Instructor Registration Drafts" }

type Props = {
  searchParams: Promise<{ [key: string]: string | string[] | undefined }>
}

export default async function Page({ searchParams }: Props) {
  const query = parseDraftListQuery(await searchParams)
  const result = await listInstructorDrafts(query)
  return <DraftsPageView kind="instructor" query={query} result={result} />
}
