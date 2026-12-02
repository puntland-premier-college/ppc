import type { Metadata } from 'next'

import { VerifyShell } from '@/components/certificates/verify-shell'
import { verifyCertificateCode } from '@/lib/certificates/certificates'

export const metadata: Metadata = {
  title: 'Certificate verification',
  robots: { index: false, follow: false },
}
export const dynamic = 'force-dynamic'

type Props = { params: Promise<{ code: string }> }

export default async function Page({ params }: Props) {
  const { code } = await params
  const result = await verifyCertificateCode(decodeURIComponent(code))
  return (
    <VerifyShell
      initialCode={result.ok && result.code ? result.code : decodeURIComponent(code)}
      outcome={
        !result.ok
          ? { kind: 'error', message: result.message }
          : result.result
            ? { kind: 'found', certificate: result.result }
            : { kind: 'not-found' }
      }
    />
  )
}
