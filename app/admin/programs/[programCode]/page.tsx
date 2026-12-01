import { redirect } from "next/navigation"

type Props = { params: Promise<{ programCode: string }> }

/** Stable redirect to the Academic Management programs detail route. */
export default async function Page({ params }: Props) {
  const { programCode } = await params
  redirect(`/admin/academics/programs/${encodeURIComponent(programCode)}`)
}
