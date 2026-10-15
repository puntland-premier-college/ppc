const OTP_TYPES = ["signup", "invite", "magiclink", "recovery", "email_change", "email"] as const

export type AllowedOtpType = (typeof OTP_TYPES)[number]

export function isAllowedOtpType(value: string | null): value is AllowedOtpType {
  return value !== null && (OTP_TYPES as readonly string[]).includes(value)
}

/** Maps provider callback errors to a short code. Descriptions from the URL are ignored. */
export function callbackErrorCode(params: {
  error: string | null
  errorCode: string | null
}): "expired" | "link" | null {
  if (params.errorCode === "otp_expired") return "expired"
  if (params.error) return "link"
  return null
}
