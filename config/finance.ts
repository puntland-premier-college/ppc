/**
 * How students pay the college. Shown on the student Finance page.
 *
 * TODO(finance office): replace every "SET ME" value with the college's real
 * merchant numbers and bank details before going live. Leave an entry's
 * `account` empty to hide that method from students.
 */

export type PaymentChannel = {
  method: "zaad" | "evc_plus" | "sahal" | "bank_transfer" | "cash"
  label: string
  /** Merchant number, account number, or office location. */
  account: string
  /** Extra line shown under the account, e.g. bank name or opening hours. */
  detail?: string
}

export const PAYMENT_CHANNELS: PaymentChannel[] = [
  { method: "zaad", label: "Zaad", account: "SET ME", detail: "Merchant payment to Puntland Premier College" },
  { method: "evc_plus", label: "EVC Plus", account: "SET ME", detail: "Merchant payment to Puntland Premier College" },
  { method: "sahal", label: "Sahal", account: "SET ME", detail: "Merchant payment to Puntland Premier College" },
  { method: "bank_transfer", label: "Bank transfer", account: "SET ME", detail: "Bank name · account name" },
  { method: "cash", label: "Cash", account: "Finance office, main campus", detail: "Sunday–Thursday, 8:00–14:00" },
]

/** Steps shown under the payment channels. */
export const PAYMENT_STEPS = [
  "Pay the balance of an invoice using one of the methods above.",
  "Write your Student ID and the invoice number (INV-…) as the payment reference.",
  "Keep the SMS or bank slip. The finance office records the payment and your receipt appears here.",
]

export function isChannelConfigured(channel: PaymentChannel): boolean {
  return Boolean(channel.account) && channel.account !== "SET ME"
}
