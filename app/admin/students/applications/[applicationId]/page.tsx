import type { Metadata } from "next"
import { notFound } from "next/navigation"

import { ApplicationReview } from "@/components/admin/students/applications/application-review"
import { Notice } from "@/components/shared/notice"
import { getOnlineApplication } from "@/lib/admin/online-applications"

export const metadata: Metadata = { title: "Online application" }
export const dynamic = "force-dynamic"

type Props = { params: Promise<{ applicationId: string }> }

export default async function Page({ params }: Props) {
  const { applicationId } = await params
  const result = await getOnlineApplication(applicationId)
  if (!result.ok && result.notFound) notFound()
  if (!result.ok) {
    return (
      <section className="dashboard-content">
        <Notice tone="error">{result.message}</Notice>
      </section>
    )
  }
  return <ApplicationReview application={result.application} canManage={result.canManage} />
}
