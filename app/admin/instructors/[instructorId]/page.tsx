import type { Metadata } from "next"
import { notFound } from "next/navigation"
import { Suspense } from "react"

import { AdminInstructorDetails } from "@/components/admin/instructors/instructor-details"
import { Notice } from "@/components/shared/notice"
import { AdminIdentityDetailSkeleton } from "@/components/shared/skeletons"
import { getAdminInstructorByNumber } from "@/lib/admin/identity"
import { getAdminInstructorProfile } from "@/lib/admin/instructor-profile"

type Props = { params: Promise<{ instructorId: string }> }

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { instructorId } = await params
  const result = await getAdminInstructorByNumber(decodeURIComponent(instructorId))
  if (result.ok) return { title: result.instructor.name }
  return { title: "Instructor" }
}

async function InstructorDetailLoader({ params }: Props) {
  const { instructorId } = await params
  const number = decodeURIComponent(instructorId)
  const [result, profileResult] = await Promise.all([
    getAdminInstructorByNumber(number),
    getAdminInstructorProfile(number),
  ])

  if (!result.ok && "notFound" in result && result.notFound) {
    notFound()
  }

  if (!result.ok && "message" in result) {
    return (
      <section className="dashboard-content admin-student-details">
        <Notice tone="error">{result.message}</Notice>
      </section>
    )
  }

  if (!result.ok) {
    notFound()
  }

  return (
    <AdminInstructorDetails
      instructor={result.instructor}
      profile={profileResult.ok ? profileResult.profile : null}
      profileError={!profileResult.ok && "message" in profileResult ? profileResult.message : null}
    />
  )
}

export default function Page(props: Props) {
  return (
    <Suspense fallback={<AdminIdentityDetailSkeleton kind="instructor" />}>
      <InstructorDetailLoader params={props.params} />
    </Suspense>
  )
}
