import { Award } from 'lucide-react'
import type { Metadata } from 'next'
import Link from 'next/link'

import { Notice } from '@/components/shared/notice'
import { PageHeader } from '@/components/shared/page-header'
import { getPortalSession } from '@/lib/auth/access'
import { listCertificates } from '@/lib/certificates/certificates'
import { awardLabel, formatLongDate } from '@/lib/certificates/shared'

export const metadata: Metadata = { title: 'Certificates' }
export const dynamic = 'force-dynamic'

export default async function Page() {
  // The student layout requires a student session; RLS limits rows to this student.
  const session = await getPortalSession()
  const result = session ? await listCertificates({ studentUserId: session.userId }) : null

  return (
    <section className="dashboard-content student-certificates-page">
      <PageHeader
        className="assignments-header"
        eyebrow="My certificates"
        title="Certificates"
        description="Certificates the college has issued to you. Print them, or share the verification code with an employer or another institution."
      />
      {!result || !result.ok ? (
        <Notice tone="error">{result?.message ?? 'Certificates could not be loaded.'}</Notice>
      ) : result.certificates.length === 0 ? (
        <div className="student-certificates-empty">
          <Award aria-hidden="true" />
          <h2>No certificates yet</h2>
          <p>
            Your certificate is issued by the college after your program is marked completed and your fees are
            cleared. It will appear here.
          </p>
        </div>
      ) : (
        <ul className="student-certificates-list">
          {result.certificates.map((c) => (
            <li key={c.id} className={c.status === 'revoked' ? 'is-revoked' : undefined}>
              <div className="student-certificate-icon" aria-hidden="true">
                <Award />
              </div>
              <div>
                <p className="eyebrow orange-text">{awardLabel(c.programType)}</p>
                <h2>{c.programName}</h2>
                <p className="student-certificate-meta">
                  {c.number} · Issued {formatLongDate(c.issuedDate)}
                </p>
                {c.status === 'revoked' ? (
                  <p className="student-certificate-revoked">
                    This certificate was revoked. Contact the registrar&apos;s office.
                  </p>
                ) : (
                  <p className="student-certificate-meta">
                    Verification code <code>{c.verificationCode}</code>
                  </p>
                )}
              </div>
              {c.status === 'issued' ? (
                <Link className="button" href={`/student/certificates/${c.id}`}>
                  View &amp; print
                </Link>
              ) : null}
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}
