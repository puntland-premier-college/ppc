import type { Metadata } from 'next'
import { notFound } from 'next/navigation'

import { ProgramDetail } from '@/components/public/program-detail'
import { getPublicProgram, publicPrograms } from '@/data/public-programs'

type Props = { params: Promise<{ slug: string }> }

export function generateStaticParams() {
  return publicPrograms.map((item) => ({ slug: item.slug }))
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug } = await params
  const program = getPublicProgram(slug)
  return { title: program ? program.title : 'Not found' }
}

export default async function Page({ params }: Props) {
  const { slug } = await params
  const program = getPublicProgram(slug)
  if (!program) notFound()
  return <ProgramDetail program={program} />
}
