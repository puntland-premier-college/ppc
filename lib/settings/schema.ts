/**
 * Admin Settings: section registry, value shapes, defaults and validation.
 * Client-safe (no server imports). To add a section later:
 *   1. add its key to SETTINGS_SECTIONS and to the CHECK / RPC list in a migration,
 *   2. add its type, default and normalize function here,
 *   3. add its page under app/admin/settings/<slug>.
 */

export type SettingsKey = "college" | "payments" | "certificates"

/** Sections shown in the Settings sub-navigation, in order. `key` null = not stored in app_settings. */
export const SETTINGS_SECTIONS: Array<{
  slug: string
  label: string
  description: string
  key: SettingsKey | null
  /** Admin permission section needed to open it; null = every admin (own account). */
  section: "settings" | "users" | null
}> = [
  { slug: "general", label: "College details", description: "Name, address and contact details", key: "college", section: "settings" },
  { slug: "payments", label: "Payment methods", description: "How students pay fees", key: "payments", section: "settings" },
  { slug: "certificates", label: "Certificates", description: "City and signatures printed on certificates", key: "certificates", section: "settings" },
  { slug: "users", label: "Staff", description: "Admin users and their roles", key: null, section: "users" },
  { slug: "roles", label: "Roles", description: "What each role can see and change", key: null, section: "users" },
  { slug: "account", label: "My account", description: "Your name, phone and password", key: null, section: null },
]

/* ----------------------------- College ----------------------------- */

export type CollegeSettings = {
  name: string
  shortName: string
  tagline: string
  address: string
  city: string
  country: string
  phone: string
  email: string
  website: string
}

export const DEFAULT_COLLEGE: CollegeSettings = {
  name: "Puntland Premier College",
  shortName: "PPC",
  tagline: "",
  address: "",
  city: "",
  country: "Somalia",
  phone: "",
  email: "",
  website: "",
}

/* ----------------------------- Payments ---------------------------- */

export type PaymentMethodKey = "zaad" | "evc_plus" | "sahal" | "bank_transfer" | "cash"

export type PaymentChannelSetting = {
  method: PaymentMethodKey
  label: string
  enabled: boolean
  /** Merchant number, account number, or office location. */
  account: string
  /** Extra line, e.g. account name, bank name or opening hours. */
  detail: string
}

export type PaymentSettings = {
  channels: PaymentChannelSetting[]
  instructions: string[]
}

export const PAYMENT_METHOD_META: Array<{ method: PaymentMethodKey; label: string; accountLabel: string; detailLabel: string }> = [
  { method: "zaad", label: "Zaad", accountLabel: "Merchant number", detailLabel: "Merchant name" },
  { method: "evc_plus", label: "EVC Plus", accountLabel: "Merchant number", detailLabel: "Merchant name" },
  { method: "sahal", label: "Sahal", accountLabel: "Merchant number", detailLabel: "Merchant name" },
  { method: "bank_transfer", label: "Bank transfer", accountLabel: "Account number", detailLabel: "Bank and account name" },
  { method: "cash", label: "Cash", accountLabel: "Where to pay", detailLabel: "Opening hours" },
]

export const DEFAULT_PAYMENTS: PaymentSettings = {
  channels: [
    { method: "zaad", label: "Zaad", enabled: false, account: "", detail: "Puntland Premier College" },
    { method: "evc_plus", label: "EVC Plus", enabled: false, account: "", detail: "Puntland Premier College" },
    { method: "sahal", label: "Sahal", enabled: false, account: "", detail: "Puntland Premier College" },
    { method: "bank_transfer", label: "Bank transfer", enabled: false, account: "", detail: "" },
    { method: "cash", label: "Cash", enabled: true, account: "Finance office, main campus", detail: "Sunday–Thursday, 8:00–14:00" },
  ],
  instructions: [
    "Pay the balance of an invoice using one of the methods above.",
    "Write your Student ID and the invoice number (INV-…) as the payment reference.",
    "Keep the SMS or bank slip. The finance office records the payment and your receipt appears here.",
  ],
}

/* --------------------------- Certificates -------------------------- */

export type CertificateSignatory = { title: string; name: string }

export type CertificateSettings = {
  /** Printed under the college name, e.g. "Garowe, Puntland · Somalia". */
  placeLine: string
  signatories: [CertificateSignatory, CertificateSignatory]
}

export const DEFAULT_CERTIFICATES: CertificateSettings = {
  placeLine: "Puntland · Somalia",
  signatories: [
    { title: "Registrar", name: "" },
    { title: "President", name: "" },
  ],
}

/* ---------------------------- Validation --------------------------- */

export type Normalized<T> = { ok: true; value: T } | { ok: false; message: string }

type Raw = Record<string, unknown>
const text = (v: unknown, max: number) => (typeof v === "string" ? v.trim().slice(0, max + 1) : "")
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/
const PHONE = /^\+?[0-9 ()-]{6,20}$/

function isRaw(v: unknown): v is Raw {
  return Boolean(v) && typeof v === "object" && !Array.isArray(v)
}

export function normalizeCollege(input: unknown): Normalized<CollegeSettings> {
  const raw = isRaw(input) ? input : {}
  const value: CollegeSettings = {
    name: text(raw.name, 120),
    shortName: text(raw.shortName, 20),
    tagline: text(raw.tagline, 160),
    address: text(raw.address, 200),
    city: text(raw.city, 80),
    country: text(raw.country, 80),
    phone: text(raw.phone, 30),
    email: text(raw.email, 120),
    website: text(raw.website, 200),
  }
  if (value.name.length < 3) return { ok: false, message: "College name is required." }
  if (value.name.length > 120) return { ok: false, message: "College name is too long." }
  if (!value.shortName) return { ok: false, message: "Short name is required (e.g. PPC)." }
  for (const [k, max] of [["shortName", 20], ["tagline", 160], ["address", 200], ["city", 80], ["country", 80], ["website", 200]] as const) {
    if (value[k].length > max) return { ok: false, message: `${k} is too long.` }
  }
  if (value.phone && !PHONE.test(value.phone)) return { ok: false, message: "Enter a valid phone number, e.g. +252 90 7000000." }
  if (value.email && !EMAIL.test(value.email)) return { ok: false, message: "Enter a valid email address." }
  if (value.website) {
    try {
      const url = new URL(value.website)
      if (url.protocol !== "https:" && url.protocol !== "http:") throw new Error("bad")
    } catch {
      return { ok: false, message: "Website must start with https://" }
    }
  }
  return { ok: true, value }
}

export function normalizePayments(input: unknown): Normalized<PaymentSettings> {
  const raw = isRaw(input) ? input : {}
  const rawChannels = Array.isArray(raw.channels) ? raw.channels : []
  const channels: PaymentChannelSetting[] = []
  for (const meta of PAYMENT_METHOD_META) {
    const found = rawChannels.find((c) => isRaw(c) && c.method === meta.method) as Raw | undefined
    const channel: PaymentChannelSetting = {
      method: meta.method,
      label: meta.label,
      enabled: found ? found.enabled === true : false,
      account: text(found?.account, 80),
      detail: text(found?.detail, 120),
    }
    if (channel.account.length > 80) return { ok: false, message: `${meta.label}: ${meta.accountLabel.toLowerCase()} is too long.` }
    if (channel.detail.length > 120) return { ok: false, message: `${meta.label}: ${meta.detailLabel.toLowerCase()} is too long.` }
    if (channel.enabled && !channel.account) {
      return { ok: false, message: `${meta.label} is turned on but has no ${meta.accountLabel.toLowerCase()}.` }
    }
    channels.push(channel)
  }
  if (!channels.some((c) => c.enabled)) return { ok: false, message: "Turn on at least one payment method." }
  const instructions = (Array.isArray(raw.instructions) ? raw.instructions : [])
    .map((s) => text(s, 240))
    .filter(Boolean)
  if (instructions.some((s) => s.length > 240)) return { ok: false, message: "Each instruction must be 240 characters or fewer." }
  if (instructions.length > 8) return { ok: false, message: "Use at most 8 instructions." }
  return { ok: true, value: { channels, instructions } }
}

export function normalizeCertificates(input: unknown): Normalized<CertificateSettings> {
  const raw = isRaw(input) ? input : {}
  const rawSigs = Array.isArray(raw.signatories) ? raw.signatories : []
  const sig = (i: number): CertificateSignatory => {
    const s = isRaw(rawSigs[i]) ? (rawSigs[i] as Raw) : {}
    return { title: text(s.title, 60), name: text(s.name, 80) }
  }
  const value: CertificateSettings = { placeLine: text(raw.placeLine, 80), signatories: [sig(0), sig(1)] }
  if (value.placeLine.length > 80) return { ok: false, message: "Place line is too long." }
  for (const s of value.signatories) {
    if (!s.title) return { ok: false, message: "Each signature line needs a title (e.g. Registrar)." }
    if (s.title.length > 60 || s.name.length > 80) return { ok: false, message: "Signature title or name is too long." }
  }
  return { ok: true, value }
}

/** Stored value merged over defaults; invalid stored data falls back to defaults. */
export function readCollege(stored: unknown): CollegeSettings {
  const merged = { ...DEFAULT_COLLEGE, ...(isRaw(stored) ? stored : {}) }
  const n = normalizeCollege(merged)
  return n.ok ? n.value : DEFAULT_COLLEGE
}

export function readPayments(stored: unknown): PaymentSettings {
  if (!isRaw(stored)) return DEFAULT_PAYMENTS
  const n = normalizePayments(stored)
  return n.ok ? n.value : DEFAULT_PAYMENTS
}

export function readCertificates(stored: unknown): CertificateSettings {
  if (!isRaw(stored)) return DEFAULT_CERTIFICATES
  const n = normalizeCertificates(stored)
  return n.ok ? n.value : DEFAULT_CERTIFICATES
}

/** Channels students should see: turned on and with an account filled in. */
export function visibleChannels(settings: PaymentSettings): PaymentChannelSetting[] {
  return settings.channels.filter((c) => c.enabled && c.account)
}

/* --------------------------- Change history -------------------------- */

/** Plain-language list of what changed between two saved payment settings. */
export function describePaymentChanges(oldValue: unknown, newValue: unknown): string[] {
  if (!isRaw(oldValue)) return ["Payment methods saved for the first time."]
  const before = readPayments(oldValue)
  const after = readPayments(newValue)
  const out: string[] = []
  for (const meta of PAYMENT_METHOD_META) {
    const a = before.channels.find((c) => c.method === meta.method)
    const b = after.channels.find((c) => c.method === meta.method)
    if (!a || !b) continue
    if (a.enabled !== b.enabled) out.push(`${meta.label} turned ${b.enabled ? "on" : "off"}.`)
    if (a.account !== b.account) {
      out.push(`${meta.label} ${meta.accountLabel.toLowerCase()}: ${a.account || "(empty)"} → ${b.account || "(empty)"}.`)
    }
    if (a.detail !== b.detail) {
      out.push(`${meta.label} ${meta.detailLabel.toLowerCase()}: ${a.detail || "(empty)"} → ${b.detail || "(empty)"}.`)
    }
  }
  if (before.instructions.join("\n") !== after.instructions.join("\n")) out.push("Payment steps for students were edited.")
  return out.length ? out : ["Saved with no visible changes."]
}
