import { ArrowLeft } from 'lucide-react'
import Link from 'next/link'
import type { ReactNode } from 'react'

import { PrintButton } from '@/components/reports/charts'
import { formatInstantInEat } from '@/lib/timezone/somalia'

export function ReportHeader({
  eyebrow,
  title,
  description,
  back = { href: '/admin/reports', label: 'All reports' },
  actions,
}: {
  eyebrow: string
  title: string
  description: string
  back?: { href: string; label: string } | null
  actions?: ReactNode
}) {
  return (
    <>
      {back ? (
        <Link className="student-course-back no-print" href={back.href}>
          <ArrowLeft aria-hidden /> {back.label}
        </Link>
      ) : null}
      <header className="rpt-head">
        <div>
          <p className="eyebrow orange-text">{eyebrow}</p>
          <h1>{title}</h1>
          <p>
            {description} <span className="rpt-generated">Generated {formatInstantInEat(new Date().toISOString())}.</span>
          </p>
        </div>
        <div className="rpt-head-actions no-print">
          {actions}
          <PrintButton />
        </div>
      </header>
    </>
  )
}
