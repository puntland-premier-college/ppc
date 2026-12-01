import { redirect } from "next/navigation"

type Props = { params: Promise<{ yearId: string }> }

/** Stable redirect to the Academic Management academic year detail route. */
export default async function Page({ params }: Props) {
  const { yearId } = await params
  redirect(`/admin/academics/academic-years/${encodeURIComponent(yearId)}`)
}
