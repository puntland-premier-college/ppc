'use client'

import { useMemo, useState, useTransition, type FormEvent } from 'react'
import { useRouter } from 'next/navigation'

import { Modal } from '@/components/shared/modal'
import { Notice } from '@/components/shared/notice'
import { recordManualPayment } from '@/lib/admin/payment-actions'
import type { PaymentMutationResult } from '@/lib/admin/payment-mutations'
import type { PaymentFormOptions } from '@/lib/admin/payment-shared'
import { formatMoney } from '@/lib/format'
import type { PaymentMethod } from '@/types'

export type PaymentFormSaveResult = Extract<PaymentMutationResult, { ok: true }>

export function PaymentFormModal({
  options,
  onClose,
  onSaved,
}: {
  options: PaymentFormOptions
  onClose: () => void
  onSaved: (result: PaymentFormSaveResult) => void
}) {
  const router = useRouter()
  const [error, setError] = useState('')
  const [pending, startTransition] = useTransition()
  const [confirmOpen, setConfirmOpen] = useState(false)
  const [pendingForm, setPendingForm] = useState<FormData | null>(null)

  const [invoiceId, setInvoiceId] = useState(options.invoices[0]?.id ?? '')
  const [amount, setAmount] = useState('')
  const [method, setMethod] = useState<PaymentMethod>('Sahal')
  const [reference, setReference] = useState('')

  const selected = useMemo(
    () => options.invoices.find((item) => item.id === invoiceId),
    [options.invoices, invoiceId],
  )

  function fillBalance() {
    if (selected) setAmount(String(selected.balance))
  }

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setError('')
    if (!invoiceId || !selected) {
      setError('Select an invoice with an outstanding balance.')
      return
    }
    const formData = new FormData()
    formData.set('invoiceId', invoiceId)
    formData.set('amount', amount)
    formData.set('paymentMethod', method)
    formData.set('paymentReference', reference)
    setPendingForm(formData)
    setConfirmOpen(true)
  }

  function handleConfirm() {
    if (!pendingForm) return
    startTransition(async () => {
      const result = await recordManualPayment(pendingForm)
      if (!result.ok) {
        setError(result.message)
        setConfirmOpen(false)
        setPendingForm(null)
        return
      }
      setConfirmOpen(false)
      setPendingForm(null)
      router.refresh()
      onSaved(result)
    })
  }

  return (
    <>
      <Modal
        className="admin-course-form"
        onClose={pending || confirmOpen ? () => undefined : onClose}
        showClose={!pending && !confirmOpen}
        labelledBy="payment-form-title"
      >
        <div className="eyebrow orange-text">Manual payment</div>
        <h2 id="payment-form-title">Record Payment</h2>
        <p className="modal-muted">
          Use only after you have confirmed the money was actually received or independently
          verified. This records an admin-confirmed payment and settles the invoice in the database.
          It does not call Waafi, Sahal, Zaad, or EVC Plus APIs.
        </p>
        {error ? (
          <Notice tone="error" className="provision-form-notice">
            {error}
          </Notice>
        ) : null}
        <form onSubmit={handleSubmit}>
          <div className="course-form-grid">
            <label className="full-field">
              Invoice
              <select
                required
                disabled={pending || options.invoices.length === 0}
                value={invoiceId}
                onChange={(event) => {
                  setInvoiceId(event.target.value)
                  setAmount('')
                }}
              >
                <option value="">Select invoice</option>
                {options.invoices.map((item) => (
                  <option key={item.id} value={item.id}>
                    {item.invoiceNumber} · {item.studentName} · balance{" "}
                    {formatMoney(item.balance, item.currency)}
                  </option>
                ))}
              </select>
            </label>

            {selected ? (
              <div className="selection-summary full-field">
                <strong>
                  {selected.invoiceNumber} · {selected.studentName}
                </strong>
                <div className="enrollment-id">
                  Amount {formatMoney(selected.amount, selected.currency)} · Paid{" "}
                  {formatMoney(selected.amountPaid, selected.currency)} · Balance{" "}
                  {formatMoney(selected.balance, selected.currency)}
                </div>
                <div className="enrollment-id">{selected.description}</div>
              </div>
            ) : null}

            <label>
              Amount received (USD)
              <input
                required
                type="number"
                min={0.01}
                step="0.01"
                value={amount}
                disabled={pending || !selected}
                onChange={(event) => setAmount(event.target.value)}
              />
            </label>
            <label>
              <span className="sr-only">Fill balance</span>
              <button
                type="button"
                className="outline-button"
                style={{ marginTop: 22 }}
                disabled={pending || !selected}
                onClick={fillBalance}
              >
                Use full balance
              </button>
            </label>
            <label>
              Payment method
              <select
                value={method}
                disabled={pending}
                onChange={(event) => setMethod(event.target.value as PaymentMethod)}
              >
                <option value="Sahal">Sahal</option>
                <option value="Zaad">Zaad</option>
                <option value="EVC Plus">EVC Plus</option>
              </select>
            </label>
            <label className="full-field">
              Payment reference (optional)
              <input
                value={reference}
                disabled={pending}
                maxLength={120}
                placeholder="Leave blank to auto-generate ADMIN-PAY-YYYY-nnn"
                onChange={(event) => setReference(event.target.value)}
              />
            </label>
          </div>
          <div className="modal-actions">
            <button type="button" className="outline-button" onClick={onClose} disabled={pending}>
              Cancel
            </button>
            <button
              type="submit"
              className="button"
              disabled={pending || options.invoices.length === 0}
            >
              Review & Record
            </button>
          </div>
        </form>
      </Modal>

      {confirmOpen && pendingForm && selected ? (
        <Modal
          className="admin-course-form"
          onClose={pending ? () => undefined : () => setConfirmOpen(false)}
          showClose={!pending}
          labelledBy="payment-confirm-title"
        >
          <div className="eyebrow orange-text">Confirm payment</div>
          <h2 id="payment-confirm-title">Settle this payment?</h2>
          <p>
            {formatMoney(Number(amount) || 0)} via {method} against {selected.invoiceNumber} (
            {selected.studentName}). Current balance{" "}
            {formatMoney(selected.balance, selected.currency)}.
          </p>
          <p className="modal-muted">
            Confirm only if funds are already verified. This inserts an admin-confirmed successful
            payment (no provider transaction) and calls settle_successful_payment. Invoice
            amount_paid is updated only by settlement — not from the browser.
          </p>
          <div className="modal-actions">
            <button
              type="button"
              className="outline-button"
              disabled={pending}
              onClick={() => {
                setConfirmOpen(false)
                setPendingForm(null)
              }}
            >
              Back
            </button>
            <button type="button" className="button" disabled={pending} onClick={handleConfirm}>
              {pending ? 'Recording…' : 'Confirm & Settle'}
            </button>
          </div>
        </Modal>
      ) : null}
    </>
  )
}
