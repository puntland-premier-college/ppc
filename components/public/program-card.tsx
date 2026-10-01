import { ArrowRight, GraduationCap } from 'lucide-react'
import Link from 'next/link'

import type { PublicProgram } from '@/types'

export function ProgramCard({ program }: { program: PublicProgram }) {
  return (
    <article className="program-card">
      <div className={`program-art ${program.accent}`}>
        <GraduationCap />
        <span>{program.type}</span>
      </div>
      <div className="program-body">
        <div className="eyebrow">{program.duration} · Flexible study</div>
        <h3>{program.title}</h3>
        <p>{program.description}</p>
        <Link className="text-link" href={`/programs/${program.slug}`}>
          View program <ArrowRight />
        </Link>
      </div>
    </article>
  )
}
