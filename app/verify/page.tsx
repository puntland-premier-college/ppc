import type { Metadata } from 'next'
import { redirect } from 'next/navigation'

import { VerifyShell } from '@/components/certificates/verify-shell'
import { normalizeVerificationCode } from '@/lib/certificates/shared'

export const metadata: Metadata = { title: 'Verify a certificate' }

type Props = { searchParams: Promise<{ code?: string }> }

export default async function Page({ searchParams }: Props) {
  const { code } = await searchParams
  if (code) {
    const normalized = normalizeVerificationCode(code)
    if (normalized) redirect(`/verify/${normalized}`)
  }
  return <VerifyShell initialCode={code ?? ''} invalid={Boolean(code)} />
}
