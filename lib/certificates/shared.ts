/**
 * Client-safe certificate types and formatting (no server imports).
 */

export type CertificateStatus = "issued" | "revoked"

export type CertificateRecord = {
  id: string
  number: string
  verificationCode: string
  status: CertificateStatus
  studentUserId: string
  studentNumber: string
  studentName: string
  programCode: string
  programName: string
  programType: string
  issuedDate: string
  completionDate: string | null
  overrideReason: string | null
  revokedAt: string | null
  revocationReason: string | null
  createdAt: string
}

/** A completed enrollment that may receive a certificate. */
export type EligibleEnrollment = {
  enrollmentId: string
  studentUserId: string
  studentNumber: string
  studentName: string
  studentArchived: boolean
  programCode: string
  programName: string
  completedAt: string | null
  balance: number
}

export type PublicVerification = {
  certificateNumber: string
  studentName: string
  programCode: string
  programName: string
  programType: string
  issuedDate: string
  completionDate: string | null
  status: CertificateStatus
  revokedAt: string | null
}

/** Award wording printed on the certificate, from the program type snapshot. */
export function awardLabel(programType: string): string {
  switch (programType) {
    case "bachelor":
      return "Bachelor's Degree"
    case "diploma":
      return "Diploma"
    default:
      return "Certificate of Completion"
  }
}

/** "2026-12-02" → "2 December 2026" (calendar date, no timezone shift). */
export function formatLongDate(iso: string | null | undefined): string {
  if (!iso) return "—"
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(iso)
  if (!match) return iso
  const date = new Date(Date.UTC(Number(match[1]), Number(match[2]) - 1, Number(match[3])))
  return new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" }).format(date)
}

/** Accepts "b88f755b4c5a", "B88F-755B-4C5A", spaces etc. Returns "B88F-755B-4C5A" or null. */
export function normalizeVerificationCode(raw: string | null | undefined): string | null {
  const compact = (raw ?? "").toUpperCase().replace(/[^A-Z0-9]/g, "")
  if (compact.length !== 12) return null
  return `${compact.slice(0, 4)}-${compact.slice(4, 8)}-${compact.slice(8, 12)}`
}
