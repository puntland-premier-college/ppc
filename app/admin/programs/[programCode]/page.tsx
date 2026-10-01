import type { Metadata } from 'next'
import { notFound } from 'next/navigation'

import { AdminProgramDetails } from '@/components/admin/programs/program-details'
import { getProgram, programs } from '@/data/programs'

type Props = { params: Promise<{ programCode: string }> }

export function generateStaticParams() {
  return programs.map((item) => ({ programCode: item.code }))
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { programCode } = await params
  const program = getProgram(programCode)
  return { title: program ? program.name : 'Not found' }
}

export default async function Page({ params }: Props) {
  const { programCode } = await params
  const program = getProgram(programCode)
  if (!program) notFound()
  return <AdminProgramDetails program={program} />
}
