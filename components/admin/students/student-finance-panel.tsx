'use client'

import { BadgePercent, Wallet } from 'lucide-react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { useState, useTransition } from 'react'

import { PaymentFormModal } from '@/components/admin/finance/payment-form-modal'
import {
  StatementInvoices,
  StatementPayments,
  StatementTotals,
  discountLabel,
} from '@/components/finance/statement-view'
import { Modal } from '@/components/shared/modal'
import { Notice } from '@/components/shared/notice'
import { grantDiscount, revokeDiscount } from '@/lib/admin/discount-actions'
import { FEE_TYPE_OPTIONS } from '@/lib/admin/fee-shared'
import type { PaymentFormOptions } from '@/lib/admin/payment-shared'
import type { StudentStatement } from '@/lib/finance/statement'
import { formatInstantInEat } from '@/lib/timezone/somalia'

/** Finance section of the admin student page: statement + payments + scholarships. */
export function StudentFinancePanel({
  studentUserId,
  statement,
  paymentOptions,
  disabled,
}: {
  studentUserId: string
  statement: StudentStatement
  paymentOptions: PaymentFormOptions
  disabled?: boolean
}) {
  const router = useRouter()
  const [payInvoice, setPayInvoice] = useState<string | null>(null)
  const [discountOpen, setDiscountOpen] = useState(false)
  const [kind, setKind] = useState<'percent' | 'fixed'>('percent')
  const [value, setValue] = useState('')
  const [feeType, setFeeType] = useState('tuition')
  const [reason, setReason] = useState('')
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [pending, startTransition] = useTransition()
  const active = statement.discounts.filter((d) => d.status === 'active')
  const history = statement.discounts.filter((d) => d.status === 'revoked')

  function saveDiscount() {
    setError('')
    const fd = new FormData()
    fd.set('studentUserId', studentUserId)
    fd.set('kind', kind)
    fd.set('value', value)
    fd.set('feeType', feeType)
    fd.set('reason', reason)
    startTransition(async () => {
      const result = await grantDiscount(fd)
      if (!result.ok) {
        setError(result.message)
        return
      }
      setDiscountOpen(false)
      setNotice(result.message)
      router.refresh()
    })
  }

  function revoke(id: string, label: string) {
    const why = window.prompt(`Revoke "${label}"? Optional reason:`, '')
    if (why === null) return
    const fd = new FormData()
    fd.set('discountId', id)
    fd.set('reason', why)
    startTransition(async () => {
      const result = await revokeDiscount(fd)
      setNotice(result.message)
      if (result.ok) router.refresh()
    })
  }

  const openInvoices = paymentOptions.invoices.length

  return (
    <section className="student-profile-section student-finance-panel" aria-labelledby="student-finance-title">
      <div className="student-finance-head">
        <h2 id="student-finance-title">
          <span aria-hidden="true">
            <Wallet />
          </span>
          Finance
        </h2>
        <div className="student-finance-actions">
          <button
            type="button"
            className="outline-button lifecycle-button"
            onClick={() => {
              setKind('percent')
              setValue('')
              setFeeType('tuition')
              setReason('')
              setError('')
              setDiscountOpen(true)
            }}
            disabled={disabled}
          >
            <BadgePercent aria-hidden="true" /> Add scholarship
          </button>
          <button
            type="button"
            className="button"
            onClick={() => setPayInvoice(paymentOptions.invoices[0]?.id ?? '')}
            disabled={disabled || openInvoices === 0}
            title={openInvoices === 0 ? 'No open invoices to pay' : undefined}
          >
            Record payment
          </button>
        </div>
      </div>

      {notice ? <Notice tone="success">{notice}</Notice> : null}

      <StatementTotals statement={statement} />

      {active.length || history.length ? (
        <div className="student-finance-discounts">
          <h3 className="student-profile-subheading">Scholarships &amp; discounts</h3>
          <ul>
            {active.map((d) => (
              <li key={d.id}>
                <div>
                  <strong>{discountLabel(d)}</strong>
                  <small>
                    {d.reason} · since {formatInstantInEat(d.createdAt)}
                  </small>
                </div>
                <button
                  type="button"
                  className="outline-button"
                  onClick={() => revoke(d.id, discountLabel(d))}
                  disabled={pending || disabled}
                >
                  Revoke
                </button>
              </li>
            ))}
            {history.map((d) => (
              <li key={d.id} className="is-revoked">
                <div>
                  <strong>{discountLabel(d)}</strong>
                  <small>
                    Revoked {d.revokedAt ? formatInstantInEat(d.revokedAt) : ''}
                    {d.revokeReason ? ` · ${d.revokeReason}` : ''} · was: {d.reason}
                  </small>
                </div>
              </li>
            ))}
          </ul>
        </div>
      ) : null}

      <h3 className="student-profile-subheading">Invoices</h3>
      <StatementInvoices
        statement={statement}
        invoiceHref={(id) => `/admin/finance/invoices/${id}`}
        action={
          disabled
            ? undefined
            : (invoiceId) => (
                <button type="button" className="text-link" onClick={() => setPayInvoice(invoiceId)}>
                  Record payment
                </button>
              )
        }
      />

      <h3 className="student-profile-subheading">Payments &amp; receipts</h3>
      <StatementPayments
        statement={statement}
        receiptHref={(id) => `/admin/finance/receipts/${id}`}
        paymentHref={(id) => `/admin/finance/payments/${id}`}
      />

      <p className="student-profile-note">
        New invoices are generated under <Link className="text-link" href="/admin/finance/invoices">Finance → Invoices</Link>; scholarships apply to invoices generated after they are added.
      </p>

      {payInvoice !== null ? (
        <PaymentFormModal
          options={paymentOptions}
          defaultInvoiceId={payInvoice || undefined}
          onClose={() => setPayInvoice(null)}
          onSaved={(result) => {
            setPayInvoice(null)
            setNotice(result.message)
          }}
        />
      ) : null}

      {discountOpen ? (
        <Modal onClose={pending ? () => undefined : () => setDiscountOpen(false)} showClose={!pending}>
          <div className="eyebrow orange-text">Scholarship / discount</div>
          <h2>Add scholarship or discount</h2>
          <p className="modal-muted">
            Applied automatically to invoices generated from now on. Invoices already issued do not change.
          </p>
          <div className="student-enrollment-choices" role="radiogroup" aria-label="Discount type">
            {(
              [
                ['percent', 'Percentage', 'e.g. 50% scholarship'],
                ['fixed', 'Fixed amount', 'e.g. USD 100 off each invoice'],
              ] as const
            ).map(([k, label, hint]) => (
              <label key={k} className={kind === k ? 'is-selected' : undefined}>
                <input type="radio" name="discountKind" checked={kind === k} onChange={() => setKind(k)} />
                <span>
                  <strong>{label}</strong>
                  <small>{hint}</small>
                </span>
              </label>
            ))}
          </div>
          <label className="student-enrollment-select">
            {kind === 'percent' ? 'Percentage (1–100)' : 'Amount (USD)'}
            <input
              type="number"
              min={0.01}
              max={kind === 'percent' ? 100 : undefined}
              step="0.01"
              value={value}
              onChange={(e) => setValue(e.target.value)}
              disabled={pending}
            />
          </label>
          <label className="student-enrollment-select">
            Applies to
            <select value={feeType} onChange={(e) => setFeeType(e.target.value)} disabled={pending}>
              <option value="">All fee types</option>
              {FEE_TYPE_OPTIONS.map((t) => (
                <option key={t.value} value={t.value}>
                  {t.label} fees
                </option>
              ))}
            </select>
          </label>
          <label className="student-enrollment-select">
            Reason
            <input
              value={reason}
              maxLength={300}
              onChange={(e) => setReason(e.target.value)}
              placeholder="e.g. Merit scholarship 2026–2027"
              disabled={pending}
            />
          </label>
          {error ? <Notice tone="error">{error}</Notice> : null}
          <div className="modal-actions">
            <button type="button" className="outline-button" onClick={() => setDiscountOpen(false)} disabled={pending}>
              Cancel
            </button>
            <button
              type="button"
              className="button"
              onClick={saveDiscount}
              disabled={pending || !value || reason.trim().length < 3}
            >
              {pending ? 'Saving…' : 'Add'}
            </button>
          </div>
        </Modal>
      ) : null}
    </section>
  )
}
