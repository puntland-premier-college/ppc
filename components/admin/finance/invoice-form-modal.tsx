'use client'

import { useMemo, useState, useTransition, type FormEvent } from 'react'
import { useRouter } from 'next/navigation'

import { Modal } from '@/components/shared/modal'
import { Notice } from '@/components/shared/notice'
import {
  createInvoice,
  updateInvoice,
} from '@/lib/admin/invoice-actions'
import type { InvoiceMutationResult } from '@/lib/admin/invoice-mutations'
import type { InvoiceFormOptions } from '@/lib/admin/invoice-shared'
import { formatMoney } from '@/lib/format'
import type { Invoice } from '@/types'

export type InvoiceFormSaveResult = Extract<InvoiceMutationResult, { ok: true }>

export function InvoiceFormModal({
  invoice,
  options,
  onClose,
  onSaved,
}: {
  invoice?: Invoice | null
  options: InvoiceFormOptions
  onClose: () => void
  onSaved: (result: InvoiceFormSaveResult) => void
}) {
  const isEdit = Boolean(invoice)
  const router = useRouter()
  const [error, setError] = useState('')
  const [pending, startTransition] = useTransition()
  const [confirmOpen, setConfirmOpen] = useState(false)
  const [pendingForm, setPendingForm] = useState<FormData | null>(null)

  const [enrollmentId, setEnrollmentId] = useState(invoice?.enrollmentId || '')
  const [feeStructureId, setFeeStructureId] = useState(invoice?.feeStructureId || '')
  const [description, setDescription] = useState(invoice?.description ?? '')
  const [amount, setAmount] = useState(invoice ? String(invoice.amount) : '')
  const [dueDate, setDueDate] = useState(invoice?.dueDateIso ?? '')
  const [status, setStatus] = useState(
    invoice?.status === 'Draft' ? 'Draft' : 'Unpaid',
  )

  const selectedEnrollment = useMemo(
    () => options.enrollments.find((item) => item.id === enrollmentId),
    [options.enrollments, enrollmentId],
  )

  const feeOptions = useMemo(() => {
    if (!selectedEnrollment) return options.feeStructures
    const matching = options.feeStructures.filter(
      (item) => item.programId === selectedEnrollment.programId,
    )
    return matching.length > 0 ? matching : options.feeStructures
  }, [options.feeStructures, selectedEnrollment])

  const selectedFee = useMemo(
    () => options.feeStructures.find((item) => item.id === feeStructureId),
    [options.feeStructures, feeStructureId],
  )

  function applyFeeDefaults(feeId: string) {
    setFeeStructureId(feeId)
    const fee = options.feeStructures.find((item) => item.id === feeId)
    if (!fee) return
    setAmount(String(fee.amount))
    if (!description.trim()) {
      setDescription(fee.name)
    }
  }

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setError('')
    const formData = new FormData(event.currentTarget)
    formData.set('enrollmentId', enrollmentId)
    formData.set('feeStructureId', feeStructureId)
    formData.set('description', description)
    formData.set('amount', amount)
    formData.set('currency', 'USD')
    formData.set('dueDate', dueDate)
    formData.set('status', status)

    if (isEdit) {
      startTransition(async () => {
        const result = await updateInvoice(formData)
        if (!result.ok) {
          setError(result.message)
          return
        }
        router.refresh()
        onSaved(result)
      })
      return
    }

    setPendingForm(formData)
    setConfirmOpen(true)
  }

  function handleConfirmCreate() {
    if (!pendingForm) return
    startTransition(async () => {
      const result = await createInvoice(pendingForm)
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
        labelledBy="invoice-form-title"
      >
        <div className="eyebrow orange-text">Invoice</div>
        <h2 id="invoice-form-title">{isEdit ? 'Edit Invoice' : 'Create Invoice'}</h2>
        {error ? (
          <Notice tone="error" className="provision-form-notice">
            {error}
          </Notice>
        ) : null}
        <form onSubmit={handleSubmit}>
          {isEdit ? <input type="hidden" name="id" value={invoice?.id} /> : null}
          <div className="course-form-grid">
            {!isEdit ? (
              <label className="full-field">
                Student enrollment
                <select
                  required
                  disabled={pending || options.enrollments.length === 0}
                  value={enrollmentId}
                  onChange={(event) => {
                    setEnrollmentId(event.target.value)
                    setFeeStructureId('')
                  }}
                >
                  <option value="">Select enrollment</option>
                  {options.enrollments.map((item) => (
                    <option key={item.id} value={item.id}>
                      {item.studentName} · {item.studentNumber} · {item.programCode}
                      {item.academicYearName ? ` · ${item.academicYearName}` : ''}
                      {item.semesterName ? ` · ${item.semesterName}` : ''}
                    </option>
                  ))}
                </select>
              </label>
            ) : (
              <label className="full-field">
                Student
                <input
                  disabled
                  value={`${invoice?.studentName || invoice?.studentId} · ${invoice?.programName || invoice?.programId}`}
                />
              </label>
            )}

            {selectedEnrollment ? (
              <div className="selection-summary full-field">
                <strong>{selectedEnrollment.studentName}</strong>
                <div className="enrollment-id">
                  {selectedEnrollment.studentNumber} · {selectedEnrollment.programName}
                  {selectedEnrollment.academicYearName
                    ? ` · ${selectedEnrollment.academicYearName}`
                    : ''}
                  {selectedEnrollment.semesterName
                    ? ` · ${selectedEnrollment.semesterName}`
                    : ''}
                </div>
              </div>
            ) : null}

            <label className="full-field">
              Fee structure
              <select
                disabled={pending || (!isEdit && !enrollmentId)}
                value={feeStructureId}
                onChange={(event) => applyFeeDefaults(event.target.value)}
              >
                <option value="">No fee structure (custom amount)</option>
                {feeOptions.map((item) => (
                  <option key={item.id} value={item.id}>
                    {item.name} · {item.programCode} · {formatMoney(item.amount, item.currency)}
                    {item.status !== 'active' ? ` (${item.status})` : ''}
                  </option>
                ))}
              </select>
            </label>

            {selectedFee ? (
              <div className="selection-summary full-field">
                <strong>{selectedFee.name}</strong>
                <div className="enrollment-id">
                  {formatMoney(selectedFee.amount, selectedFee.currency)}
                  {selectedFee.description ? ` · ${selectedFee.description}` : ''}
                </div>
              </div>
            ) : null}

            <label className="full-field">
              Description
              <input
                required
                name="description"
                value={description}
                disabled={pending}
                maxLength={500}
                onChange={(event) => setDescription(event.target.value)}
              />
            </label>

            {!isEdit ? (
              <>
                <label>
                  Amount (USD)
                  <input
                    required
                    type="number"
                    name="amount"
                    min={0.01}
                    step="0.01"
                    value={amount}
                    disabled={pending}
                    onChange={(event) => setAmount(event.target.value)}
                  />
                </label>
                <label>
                  Currency
                  <select name="currency" defaultValue="USD" disabled>
                    <option value="USD">USD</option>
                  </select>
                </label>
                <label>
                  Initial status
                  <select
                    value={status}
                    disabled={pending}
                    onChange={(event) => setStatus(event.target.value)}
                  >
                    <option value="Unpaid">Unpaid</option>
                    <option value="Draft">Draft</option>
                  </select>
                </label>
              </>
            ) : (
              <label>
                Amount (read-only)
                <input disabled value={formatMoney(invoice?.amount ?? 0, invoice?.currency)} />
              </label>
            )}

            <label>
              Due date
              <input
                type="date"
                name="dueDate"
                value={dueDate}
                disabled={pending}
                onChange={(event) => setDueDate(event.target.value)}
              />
            </label>
          </div>
          <div className="modal-actions">
            <button type="button" className="outline-button" onClick={onClose} disabled={pending}>
              Cancel
            </button>
            <button type="submit" className="button" disabled={pending}>
              {pending ? 'Saving…' : isEdit ? 'Save Changes' : 'Review & Create'}
            </button>
          </div>
        </form>
      </Modal>

      {confirmOpen && pendingForm ? (
        <Modal
          className="admin-course-form"
          onClose={pending ? () => undefined : () => setConfirmOpen(false)}
          showClose={!pending}
          labelledBy="invoice-confirm-title"
        >
          <div className="eyebrow orange-text">Confirm invoice</div>
          <h2 id="invoice-confirm-title">Create this invoice?</h2>
          <p>
            {selectedEnrollment?.studentName || 'Student'} ·{' '}
            {selectedEnrollment?.programCode || '—'} · {formatMoney(Number(amount) || 0)}
          </p>
          <p className="modal-muted">{description}</p>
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
            <button type="button" className="button" disabled={pending} onClick={handleConfirmCreate}>
              {pending ? 'Creating…' : 'Create Invoice'}
            </button>
          </div>
        </Modal>
      ) : null}
    </>
  )
}
