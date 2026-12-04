import { BadgeCheck, CircleAlert, CircleX } from 'lucide-react'
import Image from 'next/image'
import Link from 'next/link'

import { awardLabel, formatLongDate, type PublicVerification } from '@/lib/certificates/shared'
import { getWebsiteUrl } from '@/lib/settings/website'

type Outcome =
  | { kind: 'found'; certificate: PublicVerification }
  | { kind: 'not-found' }
  | { kind: 'error'; message: string }

/** Public certificate check page. Shows only what is printed on the certificate. */
export async function VerifyShell({
  initialCode,
  outcome,
  invalid,
}: {
  initialCode: string
  outcome?: Outcome
  invalid?: boolean
}) {
  const websiteUrl = await getWebsiteUrl()
  return (
    <main className="verify-page">
      <div className="verify-card">
        <Link href={websiteUrl ?? "/login"} className="verify-brand">
          <Image src="/brand/ppc-logo.png" alt="" width={44} height={44} />
          <span>Puntland Premier College</span>
        </Link>
        <h1>Certificate verification</h1>
        <p className="verify-muted">
          Enter the 12-character verification code printed at the bottom of a PPC certificate.
        </p>
        <form action="/verify" method="get" className="verify-form">
          <input
            name="code"
            defaultValue={initialCode}
            placeholder="XXXX-XXXX-XXXX"
            aria-label="Verification code"
            autoComplete="off"
            spellCheck={false}
            required
          />
          <button className="button" type="submit">
            Verify
          </button>
        </form>

        {invalid ? (
          <div className="verify-result is-bad" role="status">
            <CircleAlert aria-hidden="true" />
            <div>
              <strong>That is not a valid code.</strong>
              <p>Codes have 12 letters and numbers, for example A1B2-C3D4-E5F6.</p>
            </div>
          </div>
        ) : null}

        {outcome?.kind === 'error' ? (
          <div className="verify-result is-bad" role="status">
            <CircleAlert aria-hidden="true" />
            <div>
              <strong>Verification unavailable</strong>
              <p>{outcome.message}</p>
            </div>
          </div>
        ) : null}

        {outcome?.kind === 'not-found' ? (
          <div className="verify-result is-bad" role="status">
            <CircleX aria-hidden="true" />
            <div>
              <strong>No certificate found</strong>
              <p>No PPC certificate has this code. Check the code, or contact the registrar&apos;s office.</p>
            </div>
          </div>
        ) : null}

        {outcome?.kind === 'found' ? (
          outcome.certificate.status === 'issued' ? (
            <div className="verify-result is-good" role="status">
              <BadgeCheck aria-hidden="true" />
              <div>
                <strong>Valid certificate</strong>
                <p>This certificate was issued by Puntland Premier College and has not been revoked.</p>
                <VerifyDetails c={outcome.certificate} />
              </div>
            </div>
          ) : (
            <div className="verify-result is-bad" role="status">
              <CircleX aria-hidden="true" />
              <div>
                <strong>Revoked certificate</strong>
                <p>
                  This certificate was revoked
                  {outcome.certificate.revokedAt
                    ? ` on ${formatLongDate(outcome.certificate.revokedAt.slice(0, 10))}`
                    : ''}{' '}
                  and is no longer valid.
                </p>
                <VerifyDetails c={outcome.certificate} />
              </div>
            </div>
          )
        ) : null}
      </div>
    </main>
  )
}

function VerifyDetails({ c }: { c: PublicVerification }) {
  return (
    <dl className="verify-details">
      <div>
        <dt>Name</dt>
        <dd>{c.studentName}</dd>
      </div>
      <div>
        <dt>Award</dt>
        <dd>
          {awardLabel(c.programType)} — {c.programName}
        </dd>
      </div>
      <div>
        <dt>Certificate No.</dt>
        <dd>{c.certificateNumber}</dd>
      </div>
      <div>
        <dt>Date of issue</dt>
        <dd>{formatLongDate(c.issuedDate)}</dd>
      </div>
    </dl>
  )
}
