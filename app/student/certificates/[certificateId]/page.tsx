import type { Metadata } from 'next'
import Link from 'next/link'
import { notFound } from 'next/navigation'

import { CertificateDocument } from '@/components/certificates/certificate-document'
import { PrintCertificateButton } from '@/components/certificates/print-certificate-button'
import { Notice } from '@/components/shared/notice'
import { getPortalSession } from '@/lib/auth/access'
import { getCertificate } from '@/lib/certificates/certificates'
import { verifyUrlFor } from '@/lib/certificates/site-origin'
import { getCertificateSettings, getCollegeSettings } from '@/lib/settings/settings'

export const metadata: Metadata = { title: 'Certificate' }
export const dynamic = 'force-dynamic'

type Props = { params: Promise<{ certificateId: string }> }

export default async function Page({ params }: Props) {
  const { certificateId } = await params
  const session = await getPortalSession()
  const result = await getCertificate(certificateId)
  // RLS already hides other students' rows; the id check is a second guard.
  if (!result.ok && result.notFound) notFound()
  if (result.ok && result.certificate.studentUserId !== session?.userId) notFound()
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
      <Link className="back-course-link no-print" href="/student/certificates">
        ← Back to Certificates
      </Link>
      {c.status === 'revoked' ? (
        <div className="no-print">
          <Notice tone="error">This certificate was revoked and is no longer valid.</Notice>
        </div>
      ) : null}
      <div className="certificate-view-layout is-single">
        <CertificateDocument
          certificate={c}
          verifyUrl={verifyUrl}
          collegeName={college.name}
          settings={certificateSettings}
        />
        <div className="certificate-student-actions no-print">
          {c.status === 'issued' ? <PrintCertificateButton /> : null}
          <p className="reports-muted">
            Anyone can confirm this certificate at <a className="text-link" href={verifyUrl}>{verifyUrl}</a>
          </p>
        </div>
      </div>
    </section>
  )
}
