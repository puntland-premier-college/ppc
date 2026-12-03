import Image from 'next/image'

import { awardLabel, formatLongDate, type CertificateRecord } from '@/lib/certificates/shared'
import { DEFAULT_CERTIFICATES, DEFAULT_COLLEGE, type CertificateSettings } from '@/lib/settings/schema'

/**
 * The printed certificate. Pure markup (works in server and client trees).
 * `verifyUrl` is the absolute public verification link printed in the footer.
 */
export function CertificateDocument({
  certificate,
  verifyUrl,
  collegeName = DEFAULT_COLLEGE.name,
  settings = DEFAULT_CERTIFICATES,
}: {
  certificate: CertificateRecord
  verifyUrl: string
  collegeName?: string
  settings?: CertificateSettings
}) {
  const [left, right] = settings.signatories
  const revoked = certificate.status === 'revoked'
  return (
    <div className="certificate-sheet" id="certificate-print-root">
      <div className="certificate-frame">
        {revoked ? (
          <div className="certificate-revoked-mark" aria-label="Revoked">
            REVOKED
          </div>
        ) : null}
        <div className="certificate-head">
          <Image src="/brand/ppc-logo.png" alt="" width={84} height={84} className="certificate-logo" priority />
          <p className="certificate-college">{collegeName}</p>
          {settings.placeLine ? <p className="certificate-place">{settings.placeLine}</p> : null}
        </div>

        <p className="certificate-kind">{awardLabel(certificate.programType)}</p>
        <p className="certificate-lead">This is to certify that</p>
        <p className="certificate-name">{certificate.studentName}</p>
        <p className="certificate-lead">
          {certificate.studentNumber ? <>Student ID {certificate.studentNumber}, </> : null}
          having fulfilled all the requirements prescribed by the college, has been awarded
        </p>
        <p className="certificate-program">{certificate.programName}</p>
        <p className="certificate-lead">
          {certificate.completionDate
            ? `on completion of studies on ${formatLongDate(certificate.completionDate)}.`
            : 'with all the rights and privileges pertaining thereto.'}
        </p>

        <div className="certificate-signatures">
          <div>
            <span className="certificate-line" />
            {left.name ? <span className="certificate-signer">{left.name}</span> : null}
            <strong>{left.title}</strong>
          </div>
          <div className="certificate-seal" aria-hidden="true">
            <span>PPC</span>
            <small>Official seal</small>
          </div>
          <div>
            <span className="certificate-line" />
            {right.name ? <span className="certificate-signer">{right.name}</span> : null}
            <strong>{right.title}</strong>
          </div>
        </div>

        <div className="certificate-foot">
          <div>
            <span>Certificate No.</span>
            <strong>{certificate.number}</strong>
          </div>
          <div>
            <span>Date of issue</span>
            <strong>{formatLongDate(certificate.issuedDate)}</strong>
          </div>
          <div>
            <span>Verification code</span>
            <strong>{certificate.verificationCode}</strong>
          </div>
          <p className="certificate-verify">Verify this certificate at {verifyUrl}</p>
        </div>
      </div>
    </div>
  )
}
