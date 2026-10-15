export function signInErrorMessage(code: string | undefined): string {
  switch (code) {
    case "invalid_credentials":
    case "user_not_found":
      return "Email or password is incorrect."
    case "email_not_confirmed":
      return "Confirm your email before signing in."
    case "over_request_rate_limit":
    case "over_email_send_rate_limit":
      return "Too many attempts. Wait a moment and try again."
    default:
      return "Sign-in could not be completed. Try again."
  }
}

export function passwordResetErrorMessage(code: string | undefined): string {
  switch (code) {
    case "over_request_rate_limit":
    case "over_email_send_rate_limit":
      return "Too many attempts. Wait a moment and try again."
    default:
      return "The reset email could not be sent. Try again shortly."
  }
}

export function passwordUpdateErrorMessage(code: string | undefined): string {
  switch (code) {
    case "same_password":
      return "Choose a password you have not used before."
    case "weak_password":
      return "Choose a stronger password of at least 8 characters."
    case "session_not_found":
    case "refresh_token_not_found":
      return "This reset link has expired. Request a new one."
    default:
      return "The password could not be updated. Request a new reset link and try again."
  }
}

export function loginNotice(code: string | null | undefined): string | null {
  switch (code) {
    case "expired":
      return "This link has expired. Request a new password reset."
    case "link":
      return "This sign-in link is invalid. Request a new one."
    case "config":
      return "Sign-in is not configured. Add the public Supabase URL and publishable key."
    case "unauthorized":
      return "This account does not have access to that portal."
    default:
      return null
  }
}
