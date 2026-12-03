import type { Metadata } from 'next'
import Link from 'next/link'
import { notFound } from 'next/navigation'

import { CertificateAdminActions } from '@/components/admin/certificates/certificate-admin-actions'
import { CertificateDocument } from '@/components/certificates/certificate-document'
import { Notice } from '@/components/shared/notice'
import { getCertificate } from '@/lib/certificates/certificates'
import { formatLongDate } from '@/lib/certificates/shared'
import { verifyUrlFor } from '@/lib/certificates/site-origin'
import { getCertificateSettings, getCollegeSettings } from '@/lib/settings/settings'
import { formatInstantInEat } from '@/lib/timezone/somalia'

export const dynamic = 'force-dynamic'

type Props = {
  params: Promise<{ certificateId: string }>
  searchParams: Promise<{ issued?: string }>
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { certificateId } = await params
  const result = await getCertificate(certificateId)
  return { title: result.ok ? result.certificate.number : 'Certificate' }
}

export default async function Page({ params, searchParams }: Props) {
  const { certificateId } = await params
  const { issued } = await searchParams
  const result = await getCertificate(certificateId)
  if (!result.ok && result.notFound) notFound()
  if (!result.ok) {
    return (
      <section className="dashboard-content">
        <Notice tone="error">{result.message}</Notice>
      </section>
    )
  }
  const c = result.certificate
  const [verifyUrl, college, certificateSettings] = await Promise.all([
    verifyUrlFor(c.verificationCode),
    getCollegeSettings(),
    getCertificateSettings(),
  ])

  return (
    <section className="dashboard-content certificate-view-page">
      <Link className="back-course-link no-print" href="/admin/certificates">
        ← Back to Certificates
      </Link>
      {issued === '1' && c.status === 'issued' ? (
        <div className="no-print">
          <Notice tone="success">Certificate {c.number} issued. Print it or share the verification code.</Notice>
        </div>
      ) : null}

      <div className="certificate-view-layout">
        <CertificateDocument
          certificate={c}
          verifyUrl={verifyUrl}
          collegeName={college.name}
          settings={certificateSettings}
        />

        <aside className="certificate-side no-print">
          <h2>{c.number}</h2>
          <span className={`result-status ${c.status === 'revoked' ? 'voided' : 'paid'}`}>
            {c.status === 'revoked' ? 'Revoked' : 'Issued'}
          </span>
          <dl>
            <div>
              <dt>Student</dt>
              <dd>
                <Link className="text-link" href={`/admin/students/${encodeURIComponent(c.studentNumber)}`}>
                  {c.studentName}
                </Link>{' '}
                · {c.studentNumber}
              </dd>
            </div>
            <div>
              <dt>Program</dt>
              <dd>
                {c.programCode} — {c.programName}
              </dd>
            </div>
            <div>
              <dt>Issued</dt>
              <dd>{formatLongDate(c.issuedDate)}</dd>
            </div>
            <div>
              <dt>Verification code</dt>
              <dd>
                <code>{c.verificationCode}</code>
              </dd>
            </div>
            <div>
              <dt>Public check</dt>
              <dd>
                <a className="text-link" href={verifyUrl} target="_blank" rel="noreferrer">
                  Open verification page
                </a>
              </dd>
            </div>
            {c.overrideReason ? (
              <div>
                <dt>Balance override</dt>
                <dd>{c.overrideReason}</dd>
              </div>
            ) : null}
            {c.status === 'revoked' ? (
              <div>
                <dt>Revoked</dt>
                <dd>
                  {c.revokedAt ? formatInstantInEat(c.revokedAt) : ''}
                  {c.revocationReason ? ` · ${c.revocationReason}` : ''}
                </dd>
              </div>
            ) : null}
          </dl>
          <CertificateAdminActions certificateId={c.id} number={c.number} revoked={c.status === 'revoked'} />
        </aside>
      </div>
    </section>
  )
}
