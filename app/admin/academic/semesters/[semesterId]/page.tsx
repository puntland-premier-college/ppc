import { redirect } from "next/navigation"

type Props = { params: Promise<{ semesterId: string }> }

/** Stable redirect to the Academic Management semester detail route. */
export default async function Page({ params }: Props) {
  const { semesterId } = await params
  redirect(`/admin/academics/semesters/${encodeURIComponent(semesterId)}`)
}
