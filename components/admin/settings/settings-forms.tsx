'use client'

import { Lock } from 'lucide-react'
import { useRouter } from 'next/navigation'
import { useState, useTransition, type FormEvent, type ReactNode } from 'react'

import { Notice } from '@/components/shared/notice'
import { changeMyPassword, saveSettings, updateMyProfile } from '@/lib/settings/actions'
import {
  PAYMENT_METHOD_META,
  type CertificateSettings,
  type CollegeSettings,
  type PaymentSettings,
  type SettingsKey,
} from '@/lib/settings/schema'

/* ------------------------------ shared ------------------------------ */

function useSave() {
  const router = useRouter()
  const [pending, start] = useTransition()
  const [result, setResult] = useState<{ ok: boolean; message: string } | null>(null)
  function save(run: () => Promise<{ ok: boolean; message: string }>, onOk?: () => void) {
    setResult(null)
    start(async () => {
      const r = await run()
      setResult(r)
      if (r.ok) {
        onOk?.()
        router.refresh()
      }
    })
  }
  return { pending, result, save, clear: () => setResult(null) }
}

function Field({
  label,
  hint,
  optional,
  wide,
  children,
}: {
  label: string
  hint?: string
  optional?: boolean
  wide?: boolean
  children: ReactNode
}) {
  return (
    <label className={`settings-field${wide ? ' is-wide' : ''}`}>
      <span className="settings-label">
        {label} {optional ? <span className="settings-optional">optional</span> : null}
      </span>
      {children}
      {hint ? <span className="settings-hint">{hint}</span> : null}
    </label>
  )
}

function Footer({ pending, dirty, result, label = 'Save changes' }: { pending: boolean; dirty: boolean; result: { ok: boolean; message: string } | null; label?: string }) {
  return (
    <div className="settings-footer">
      <div className="settings-footer-status" aria-live="polite">
        {result ? <Notice tone={result.ok ? 'success' : 'error'}>{result.message}</Notice> : dirty ? <span>You have unsaved changes.</span> : null}
      </div>
      <button type="submit" className="button" disabled={pending || !dirty} aria-busy={pending}>
        {pending ? 'Saving…' : label}
      </button>
    </div>
  )
}

function ReadOnlyNote() {
  return (
    <p className="settings-readonly">
      <Lock aria-hidden /> View only. Only a Super Admin can change college settings.
    </p>
  )
}

/* ------------------------------ college ----------------------------- */

export function CollegeForm({ initial, canEdit = true }: { initial: CollegeSettings; canEdit?: boolean }) {
  const [value, setValue] = useState(initial)
  const [dirty, setDirty] = useState(false)
  const { pending, result, save } = useSave()
  const set = (k: keyof CollegeSettings) => (e: { target: { value: string } }) => {
    setValue((v) => ({ ...v, [k]: e.target.value }))
    setDirty(true)
  }
  function submit(e: FormEvent) {
    e.preventDefault()
    save(() => saveSettings('college' satisfies SettingsKey, JSON.stringify(value)), () => setDirty(false))
  }
  return (
    <form onSubmit={submit} className="settings-form">
      <fieldset className="settings-fieldset" disabled={!canEdit}>
      <div className="settings-grid">
        <Field label="College name" wide>
          <input value={value.name} onChange={set('name')} required maxLength={120} disabled={pending} />
        </Field>
        <Field label="Short name" hint="Used where space is small, e.g. PPC.">
          <input value={value.shortName} onChange={set('shortName')} required maxLength={20} disabled={pending} />
        </Field>
        <Field label="Tagline" optional>
          <input value={value.tagline} onChange={set('tagline')} maxLength={160} disabled={pending} placeholder="e.g. Quality education for Puntland" />
        </Field>
      </div>
      <h3 className="settings-subhead">Address</h3>
      <div className="settings-grid">
        <Field label="Street address" optional wide>
          <input value={value.address} onChange={set('address')} maxLength={200} disabled={pending} placeholder="Building, street or district" />
        </Field>
        <Field label="City" optional>
          <input value={value.city} onChange={set('city')} maxLength={80} disabled={pending} placeholder="e.g. Garowe" />
        </Field>
        <Field label="Country" optional>
          <input value={value.country} onChange={set('country')} maxLength={80} disabled={pending} />
        </Field>
      </div>
      <h3 className="settings-subhead">Contact</h3>
      <div className="settings-grid">
        <Field label="Phone" optional>
          <input value={value.phone} onChange={set('phone')} maxLength={20} disabled={pending} placeholder="+252 90 7000000" inputMode="tel" />
        </Field>
        <Field label="Email" optional>
          <input value={value.email} onChange={set('email')} maxLength={120} disabled={pending} placeholder="info@college.edu.so" type="email" />
        </Field>
        <Field label="Website" optional wide>
          <input value={value.website} onChange={set('website')} maxLength={200} disabled={pending} placeholder="https://" type="url" />
        </Field>
      </div>
      </fieldset>
      {canEdit ? <Footer pending={pending} dirty={dirty} result={result} /> : <ReadOnlyNote />}
    </form>
  )
}

/* ------------------------------ payments ---------------------------- */

export function PaymentsForm({ initial, canEdit = true }: { initial: PaymentSettings; canEdit?: boolean }) {
  const [value, setValue] = useState(initial)
  const [dirty, setDirty] = useState(false)
  const { pending, result, save } = useSave()

  function update(index: number, patch: Partial<PaymentSettings['channels'][number]>) {
    setValue((v) => ({ ...v, channels: v.channels.map((c, i) => (i === index ? { ...c, ...patch } : c)) }))
    setDirty(true)
  }
  function submit(e: FormEvent) {
    e.preventDefault()
    save(() => saveSettings('payments', JSON.stringify(value)), () => setDirty(false))
  }

  return (
    <form onSubmit={submit} className="settings-form">
      <fieldset className="settings-fieldset" disabled={!canEdit}>
      <ul className="settings-channels">
        {value.channels.map((c, i) => {
          const meta = PAYMENT_METHOD_META.find((m) => m.method === c.method)!
          return (
            <li key={c.method} className={c.enabled ? 'is-on' : undefined}>
              <label className="settings-toggle">
                <input
                  type="checkbox"
                  checked={c.enabled}
                  disabled={pending}
                  onChange={(e) => update(i, { enabled: e.target.checked })}
                />
                <span className="settings-toggle-track" aria-hidden />
                <span className="settings-toggle-text">
                  <strong>{meta.label}</strong>
                  <small>{c.enabled ? 'Shown to students' : 'Hidden from students'}</small>
                </span>
              </label>
              <div className="settings-channel-fields">
                <Field label={meta.accountLabel}>
                  <input
                    value={c.account}
                    maxLength={80}
                    disabled={pending}
                    required={c.enabled}
                    onChange={(e) => update(i, { account: e.target.value })}
                    placeholder={c.method === 'cash' ? 'e.g. Finance office, main campus' : 'e.g. 123456'}
                  />
                </Field>
                <Field label={meta.detailLabel} optional>
                  <input
                    value={c.detail}
                    maxLength={120}
                    disabled={pending}
                    onChange={(e) => update(i, { detail: e.target.value })}
                  />
                </Field>
              </div>
            </li>
          )
        })}
      </ul>

      <h3 className="settings-subhead">Payment instructions</h3>
      <p className="settings-hint">Shown to students under the payment methods. One step per line.</p>
      <Field label="Steps" wide>
        <textarea
          rows={5}
          disabled={pending}
          value={value.instructions.join('\n')}
          onChange={(e) => {
            setValue((v) => ({ ...v, instructions: e.target.value.split('\n') }))
            setDirty(true)
          }}
        />
      </Field>
      </fieldset>
      {canEdit ? <Footer pending={pending} dirty={dirty} result={result} /> : <ReadOnlyNote />}
    </form>
  )
}

/* ---------------------------- certificates -------------------------- */

export function CertificatesForm({ initial, canEdit = true }: { initial: CertificateSettings; canEdit?: boolean }) {
  const [value, setValue] = useState(initial)
  const [dirty, setDirty] = useState(false)
  const { pending, result, save } = useSave()

  function setSig(i: 0 | 1, patch: Partial<CertificateSettings['signatories'][number]>) {
    setValue((v) => {
      const next = [...v.signatories] as CertificateSettings['signatories']
      next[i] = { ...next[i], ...patch }
      return { ...v, signatories: next }
    })
    setDirty(true)
  }
  function submit(e: FormEvent) {
    e.preventDefault()
    save(() => saveSettings('certificates', JSON.stringify(value)), () => setDirty(false))
  }

  return (
    <form onSubmit={submit} className="settings-form">
      <fieldset className="settings-fieldset" disabled={!canEdit}>
      <Field label="Place line" hint="Printed under the college name on every certificate." wide>
        <input
          value={value.placeLine}
          maxLength={80}
          disabled={pending}
          onChange={(e) => {
            setValue((v) => ({ ...v, placeLine: e.target.value }))
            setDirty(true)
          }}
          placeholder="e.g. Garowe, Puntland · Somalia"
        />
      </Field>
      <h3 className="settings-subhead">Signature lines</h3>
      <p className="settings-hint">
        The two people who sign certificates. Leave the name empty to print only the title under the line.
      </p>
      <div className="settings-signatures">
        {([0, 1] as const).map((i) => (
          <div key={i} className="settings-signature">
            <span className="settings-signature-label">{i === 0 ? 'Left signature' : 'Right signature'}</span>
            <Field label="Title">
              <input
                value={value.signatories[i].title}
                required
                maxLength={60}
                disabled={pending}
                onChange={(e) => setSig(i, { title: e.target.value })}
                placeholder={i === 0 ? 'Registrar' : 'President'}
              />
            </Field>
            <Field label="Name" optional>
              <input
                value={value.signatories[i].name}
                maxLength={80}
                disabled={pending}
                onChange={(e) => setSig(i, { name: e.target.value })}
              />
            </Field>
          </div>
        ))}
      </div>
      <div className="settings-cert-preview" aria-hidden>
        <p className="settings-cert-place">{value.placeLine || ' '}</p>
        <div>
          {value.signatories.map((s, i) => (
            <span key={i}>
              <i />
              {s.name ? <em>{s.name}</em> : null}
              <strong>{s.title || '—'}</strong>
            </span>
          ))}
        </div>
      </div>
      </fieldset>
      {canEdit ? <Footer pending={pending} dirty={dirty} result={result} /> : <ReadOnlyNote />}
    </form>
  )
}

/* ------------------------------ account ----------------------------- */

export function AccountProfileForm({ initial }: { initial: { fullName: string; phone: string; email: string } }) {
  const [fullName, setFullName] = useState(initial.fullName)
  const [phone, setPhone] = useState(initial.phone)
  const [dirty, setDirty] = useState(false)
  const { pending, result, save } = useSave()
  function submit(e: FormEvent) {
    e.preventDefault()
    const fd = new FormData()
    fd.set('fullName', fullName)
    fd.set('phone', phone)
    save(() => updateMyProfile(fd), () => setDirty(false))
  }
  return (
    <form onSubmit={submit} className="settings-form">
      <div className="settings-grid">
        <Field label="Full name">
          <input
            value={fullName}
            required
            maxLength={120}
            disabled={pending}
            onChange={(e) => {
              setFullName(e.target.value)
              setDirty(true)
            }}
          />
        </Field>
        <Field label="Phone" optional>
          <input
            value={phone}
            maxLength={20}
            inputMode="tel"
            disabled={pending}
            onChange={(e) => {
              setPhone(e.target.value)
              setDirty(true)
            }}
          />
        </Field>
        <Field label="Email" hint="Your sign-in email. Ask another admin to change it." wide>
          <input value={initial.email} disabled readOnly />
        </Field>
      </div>
      <Footer pending={pending} dirty={dirty} result={result} />
    </form>
  )
}

export function AccountPasswordForm() {
  const [form, setForm] = useState({ currentPassword: '', newPassword: '', confirmPassword: '' })
  const { pending, result, save } = useSave()
  const dirty = Boolean(form.currentPassword || form.newPassword || form.confirmPassword)
  const set = (k: keyof typeof form) => (e: { target: { value: string } }) => setForm((f) => ({ ...f, [k]: e.target.value }))
  function submit(e: FormEvent) {
    e.preventDefault()
    const fd = new FormData()
    for (const [k, v] of Object.entries(form)) fd.set(k, v)
    save(() => changeMyPassword(fd), () => setForm({ currentPassword: '', newPassword: '', confirmPassword: '' }))
  }
  return (
    <form onSubmit={submit} className="settings-form">
      <div className="settings-grid">
        <Field label="Current password" wide>
          <input type="password" autoComplete="current-password" value={form.currentPassword} onChange={set('currentPassword')} disabled={pending} required />
        </Field>
        <Field label="New password" hint="At least 8 characters, with letters and numbers.">
          <input type="password" autoComplete="new-password" value={form.newPassword} onChange={set('newPassword')} disabled={pending} required minLength={8} />
        </Field>
        <Field label="Repeat new password">
          <input type="password" autoComplete="new-password" value={form.confirmPassword} onChange={set('confirmPassword')} disabled={pending} required minLength={8} />
        </Field>
      </div>
      <Footer pending={pending} dirty={dirty} result={result} label="Change password" />
    </form>
  )
}
