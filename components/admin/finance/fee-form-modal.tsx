'use client'

import { useRouter } from 'next/navigation'
import { useState, useTransition, type FormEvent } from 'react'

import { Modal } from '@/components/shared/modal'
import { Notice } from '@/components/shared/notice'
import {
  createFeeStructure,
  updateFeeStructure,
} from '@/lib/admin/fee-actions'
import type { FeeMutationResult } from '@/lib/admin/fee-mutations'
import { FEE_TYPE_OPTIONS, type FeeFormOptions } from '@/lib/admin/fee-shared'
import type { FeeStructure, FeeStructureStatus } from '@/types'

export type FeeFormSaveResult = Extract<FeeMutationResult, { ok: true }>

export function FeeFormModal({
  fee,
  options,
  onClose,
  onSaved,
}: {
  fee?: FeeStructure | null
  options: FeeFormOptions
  onClose: () => void
  onSaved: (result: FeeFormSaveResult) => void
}) {
  const isEdit = Boolean(fee)
  const router = useRouter()
  const [error, setError] = useState('')
  const [pending, startTransition] = useTransition()

  const [programId, setProgramId] = useState(fee?.programUuid || '')
  const [name, setName] = useState(fee?.name ?? '')
  const [description, setDescription] = useState(fee?.description ?? '')
  const [amount, setAmount] = useState(fee ? String(fee.amount) : '')
  const [status, setStatus] = useState<FeeStructureStatus>(fee?.status ?? 'Active')
  const [feeType, setFeeType] = useState(fee?.feeTypeCode ?? 'tuition')
  const [academicYearId, setAcademicYearId] = useState(fee?.academicYearId ?? '')
  const [semesterId, setSemesterId] = useState(fee?.semesterId ?? '')
  const semesters = options.semesters.filter((s) => s.academicYearId === academicYearId)

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setError('')
    const formData = new FormData(event.currentTarget)
    formData.set('programId', programId)
    formData.set('name', name)
    formData.set('description', description)
    formData.set('amount', amount)
    formData.set('currency', 'USD')
    formData.set('status', status)
    formData.set('feeType', feeType)
    formData.set('academicYearId', academicYearId)
    formData.set('semesterId', semesterId)

    startTransition(async () => {
      const result = isEdit
        ? await updateFeeStructure(formData)
        : await createFeeStructure(formData)
      if (!result.ok) {
        setError(result.message)
        return
      }
      router.refresh()
      onSaved(result)
    })
  }

  return (
    <Modal
      className="admin-course-form"
      onClose={pending ? () => undefined : onClose}
      showClose={!pending}
      labelledBy="fee-form-title"
    >
      <div className="eyebrow orange-text">Fee structure</div>
      <h2 id="fee-form-title">{isEdit ? 'Edit Fee Structure' : 'Create Fee Structure'}</h2>
      {error ? (
        <Notice tone="error" className="provision-form-notice">
          {error}
        </Notice>
      ) : null}
      <form onSubmit={handleSubmit}>
        {isEdit ? <input type="hidden" name="id" value={fee?.id} /> : null}
        <div className="course-form-grid">
          <label className="full-field">
            Fee Name
            <input
              required
              name="name"
              value={name}
              disabled={pending}
              onChange={(event) => setName(event.target.value)}
              maxLength={200}
              placeholder="e.g. Tuition Fee"
            />
          </label>
          <label className="full-field">
            Program
            <select
              required
              disabled={pending || options.programs.length === 0}
              value={programId}
              onChange={(event) => setProgramId(event.target.value)}
            >
              <option value="">Select program</option>
              {options.programs.map((item) => (
                <option key={item.id} value={item.id}>
                  {item.code} · {item.name}
                </option>
              ))}
            </select>
          </label>
          <label>
            Fee type
            <select value={feeType} disabled={pending} onChange={(event) => setFeeType(event.target.value)}>
              {FEE_TYPE_OPTIONS.map((t) => (
                <option key={t.value} value={t.value}>
                  {t.label}
                </option>
              ))}
            </select>
          </label>
          <label>
            Academic year <small className="fee-form-optional">optional</small>
            <select
              value={academicYearId}
              disabled={pending}
              onChange={(event) => {
                setAcademicYearId(event.target.value)
                setSemesterId('')
              }}
            >
              <option value="">Any year</option>
              {options.academicYears.map((y) => (
                <option key={y.id} value={y.id}>
                  {y.name}
                </option>
              ))}
            </select>
          </label>
          <label>
            Semester <small className="fee-form-optional">optional</small>
            <select
              value={semesterId}
              disabled={pending || !academicYearId}
              onChange={(event) => setSemesterId(event.target.value)}
            >
              <option value="">{academicYearId ? 'Whole year' : 'Choose a year first'}</option>
              {semesters.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name}
                </option>
              ))}
            </select>
          </label>
          <p className="modal-muted full-field">
            Invoices are generated only for students enrolled in the chosen period. Leave the year empty for a fee
            that applies at any time (e.g. graduation).
          </p>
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
            Status
            <select
              value={status}
              disabled={pending}
              onChange={(event) => setStatus(event.target.value as FeeStructureStatus)}
            >
              <option value="Active">Active</option>
              <option value="Inactive">Inactive</option>
              <option value="Archived">Archived</option>
            </select>
          </label>
          <label className="full-field">
            Description
            <textarea
              name="description"
              rows={3}
              value={description}
              disabled={pending}
              onChange={(event) => setDescription(event.target.value)}
              placeholder="Optional notes for this fee"
            />
          </label>
        </div>
        <div className="modal-actions">
          <button type="button" className="outline-button" onClick={onClose} disabled={pending}>
            Cancel
          </button>
          <button type="submit" className="button" disabled={pending}>
            {pending ? 'Saving…' : isEdit ? 'Save Changes' : 'Create Fee'}
          </button>
        </div>
      </form>
    </Modal>
  )
}
