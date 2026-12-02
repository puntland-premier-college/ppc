import Image from 'next/image'

import { awardLabel, formatLongDate, type CertificateRecord } from '@/lib/certificates/shared'

/**
 * The printed certificate. Pure markup (works in server and client trees).
 * `verifyUrl` is the absolute public verification link printed in the footer.
 */
export function CertificateDocument({
  certificate,
  verifyUrl,
}: {
  certificate: CertificateRecord
  verifyUrl: string
}) {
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
          <p className="certificate-college">Puntland Premier College</p>
          <p className="certificate-place">Puntland · Somalia</p>
        </div>

        <p className="certificate-kind">{awardLabel(certificate.programType)}</p>
        <p className="certificate-lead">This is to certify that</p>
        <p className="certificate-name">{certificate.studentName}</p>
        <p className="certificate-lead">
          {certificate.studentNumber ? <>Student ID {certificate.studentNumber}, </> : null}
          having fulfilled all the requirements prescribed by the College, has been awarded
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
            <strong>Registrar</strong>
          </div>
          <div className="certificate-seal" aria-hidden="true">
            <span>PPC</span>
            <small>Official seal</small>
          </div>
          <div>
            <span className="certificate-line" />
            <strong>President</strong>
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
