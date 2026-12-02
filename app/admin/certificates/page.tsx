import type { Metadata } from 'next'

import { AdminCertificates } from '@/components/admin/certificates/admin-certificates'
import { Notice } from '@/components/shared/notice'
import { PageHeader } from '@/components/shared/page-header'
import { getAdminCertificatesData } from '@/lib/certificates/certificates'
import { eatTodayIsoDate } from '@/lib/timezone/somalia'

export const metadata: Metadata = { title: 'Certificates' }
export const dynamic = 'force-dynamic'

export default async function Page() {
  const result = await getAdminCertificatesData()

  return (
    <section className="dashboard-content certificates-admin-page">
      <PageHeader
        className="admin-page-header"
        eyebrow="Academics"
        title="Certificates"
        description="Issue certificates to students who completed their program, print them, and revoke when needed. Every certificate can be checked publicly with its verification code."
      />
      {result.ok ? (
        <AdminCertificates
          certificates={result.data.certificates}
          eligible={result.data.eligible}
          today={eatTodayIsoDate()}
        />
      ) : (
        <Notice tone="error">{result.message}</Notice>
      )}
    </section>
  )
}
