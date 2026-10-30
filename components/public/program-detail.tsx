import { ArrowRight, GraduationCap } from 'lucide-react'
import Link from 'next/link'

import { SiteHeader } from '@/components/public/site-header'
import type { PublicProgram } from '@/types'

export function ProgramDetail({ program }: { program: PublicProgram }) {
  return (
    <div>
      <div className="ppc-landing" data-theme="light">
        <SiteHeader />
      </div>
      <main className="detail-page">
        <Link className="back-link" href="/#programs">
          ← Back to programs
        </Link>
        <div className="detail-hero">
          <div>
            <div className="eyebrow orange-text">
              {program.type} · {program.duration}
            </div>
            <h1>{program.title}</h1>
            <p>{program.description}</p>
            <Link className="button" href="/#contact">
              Contact admissions <ArrowRight />
            </Link>
          </div>
          <div className="detail-mark">
            <GraduationCap />
          </div>
        </div>
        <div className="detail-columns">
          <section>
            <div className="eyebrow">Program overview</div>
            <h2>{program.headline}</h2>
            <p>{program.overview}</p>
            <div className="detail-stats">
              {program.stats.map((stat) => (
                <div key={stat.label}>
                  <strong>{stat.value}</strong>
                  <span>{stat.label}</span>
                </div>
              ))}
            </div>
          </section>
          <section className="course-preview">
            <div className="section-heading">
              <h2>Course preview</h2>
              <span className="pill">{program.previewLabel}</span>
            </div>
            {program.previewCourses.map((course, i) => (
              <div className="course-row" key={course}>
                <span>{String(i + 1).padStart(2, '0')}</span>
                <strong>{course}</strong>
                <ArrowRight />
              </div>
            ))}
          </section>
        </div>
      </main>
    </div>
  )
}
