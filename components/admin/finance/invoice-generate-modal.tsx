'use client'

import { useMemo, useState, useTransition, type FormEvent } from 'react'
import { useRouter } from 'next/navigation'

import { Modal } from '@/components/shared/modal'
import { Notice } from '@/components/shared/notice'
import {
  generateInvoices,
  previewInvoiceGeneration,
} from '@/lib/admin/invoice-actions'
import type {
  InvoiceFormOptions,
  InvoiceGenerationPreview,
  InvoiceGenerationResult,
} from '@/lib/admin/invoice-shared'
import { formatMoney } from '@/lib/format'

export function InvoiceGenerateModal({
  options,
  onClose,
  onGenerated,
}: {
  options: InvoiceFormOptions
  onClose: () => void
  onGenerated: (result: InvoiceGenerationResult) => void
}) {
  const router = useRouter()
  const [pending, startTransition] = useTransition()
  const [error, setError] = useState('')
  const [step, setStep] = useState<'configure' | 'preview' | 'confirm'>('configure')
  const [preview, setPreview] = useState<InvoiceGenerationPreview | null>(null)

  const activeFees = useMemo(
    () => options.feeStructures.filter((item) => item.status === 'active'),
    [options.feeStructures],
  )

  const [feeStructureId, setFeeStructureId] = useState(activeFees[0]?.id ?? '')
  const [academicYearId, setAcademicYearId] = useState('')
  const [semesterId, setSemesterId] = useState('')
  const [dueDate, setDueDate] = useState('')
  const [description, setDescription] = useState('')
  const [selectedEnrollmentIds, setSelectedEnrollmentIds] = useState<string[]>([])
  const [selectionMode, setSelectionMode] = useState<'all' | 'subset'>('all')

  const selectedFee = activeFees.find((item) => item.id === feeStructureId)

  const programEnrollments = useMemo(() => {
    if (!selectedFee) return []
    return options.enrollments.filter(
      (item) => item.programId === selectedFee.programId && item.status === 'active',
    )
  }, [options.enrollments, selectedFee])

  const yearOptions = useMemo(() => {
    const map = new Map<string, string>()
    for (const item of programEnrollments) {
      if (item.academicYearId) map.set(item.academicYearId, item.academicYearName || item.academicYearId)
    }
    return Array.from(map.entries()).sort((a, b) => a[1].localeCompare(b[1]))
  }, [programEnrollments])

  const semesterOptions = useMemo(() => {
    const map = new Map<string, string>()
    for (const item of programEnrollments) {
      if (academicYearId && item.academicYearId !== academicYearId) continue
      if (item.semesterId) map.set(item.semesterId, item.semesterName || item.semesterId)
    }
    return Array.from(map.entries()).sort((a, b) => a[1].localeCompare(b[1]))
  }, [programEnrollments, academicYearId])

  const filteredEnrollments = useMemo(() => {
    return programEnrollments.filter((item) => {
      if (academicYearId && item.academicYearId !== academicYearId) return false
      if (semesterId && item.semesterId !== semesterId) return false
      return true
    })
  }, [programEnrollments, academicYearId, semesterId])

  function buildFormData(): FormData {
    const formData = new FormData()
    formData.set('feeStructureId', feeStructureId)
    formData.set('academicYearId', academicYearId)
    formData.set('semesterId', semesterId)
    formData.set('dueDate', dueDate)
    formData.set('description', description)
    if (selectionMode === 'subset') {
      formData.set('enrollmentIds', selectedEnrollmentIds.join(','))
    }
    return formData
  }

  function handlePreview(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setError('')
    if (!feeStructureId) {
      setError('Select an active fee structure.')
      return
    }
    if (selectionMode === 'subset' && selectedEnrollmentIds.length === 0) {
      setError('Select at least one enrollment, or choose all eligible enrollments.')
      return
    }

    startTransition(async () => {
      const result = await previewInvoiceGeneration(buildFormData())
      if (!result.ok) {
        setError(result.message)
        return
      }
      setPreview(result.preview)
      setStep('preview')
    })
  }

  function handleConfirm() {
    if (!preview) return
    setError('')
    setStep('confirm')
  }

  function handleGenerate() {
    if (!preview) return
    setError('')
    startTransition(async () => {
      const result = await generateInvoices(buildFormData())
      if (!result.ok) {
        setError(result.message)
        setStep('preview')
        return
      }
      router.refresh()
      onGenerated(result.result)
    })
  }

  function toggleEnrollment(id: string) {
    setSelectedEnrollmentIds((current) =>
      current.includes(id) ? current.filter((item) => item !== id) : [...current, id],
    )
  }

  return (
    <Modal
      className="admin-course-form invoice-generate-modal"
      onClose={pending ? () => undefined : onClose}
      showClose={!pending}
      labelledBy="invoice-generate-title"
    >
      <div className="eyebrow orange-text">Automatic generation</div>
      <h2 id="invoice-generate-title">Generate Invoices</h2>
      <p className="modal-muted">
        Creates unpaid invoices from an active fee structure for matching active enrollments.
        Active scholarships and discounts are applied to each student automatically.
      </p>
      {error ? (
        <Notice tone="error" className="provision-form-notice">
          {error}
        </Notice>
      ) : null}

      {step === 'configure' ? (
        <form onSubmit={handlePreview}>
          <div className="course-form-grid">
            <label className="full-field">
              Fee structure
              <select
                required
                disabled={pending || activeFees.length === 0}
                value={feeStructureId}
                onChange={(event) => {
                  setFeeStructureId(event.target.value)
                  setAcademicYearId('')
                  setSemesterId('')
                  setSelectedEnrollmentIds([])
                  const fee = activeFees.find((item) => item.id === event.target.value)
                  if (fee && !description) setDescription(fee.name)
                }}
              >
                <option value="">Select fee structure</option>
                {activeFees.map((item) => (
                  <option key={item.id} value={item.id}>
                    {item.name} · {item.programCode} · {formatMoney(item.amount, item.currency)}
                  </option>
                ))}
              </select>
            </label>

            {selectedFee ? (
              <div className="selection-summary full-field">
                <strong>{selectedFee.name}</strong>
                <div className="enrollment-id">
                  {selectedFee.programName} · {formatMoney(selectedFee.amount, selectedFee.currency)} ·{' '}
                  {filteredEnrollments.length} active enrollment(s) in scope
                </div>
              </div>
            ) : null}

            <label>
              Academic year filter
              <select
                disabled={pending || !selectedFee}
                value={academicYearId}
                onChange={(event) => {
                  setAcademicYearId(event.target.value)
                  setSemesterId('')
                }}
              >
                <option value="">All years / short courses</option>
                {yearOptions.map(([id, name]) => (
                  <option key={id} value={id}>
                    {name}
                  </option>
                ))}
              </select>
            </label>
            <label>
              Semester filter
              <select
                disabled={pending || !selectedFee}
                value={semesterId}
                onChange={(event) => setSemesterId(event.target.value)}
              >
                <option value="">All semesters</option>
                {semesterOptions.map(([id, name]) => (
                  <option key={id} value={id}>
                    {name}
                  </option>
                ))}
              </select>
            </label>
            <label>
              Due date (optional)
              <input
                type="date"
                value={dueDate}
                disabled={pending}
                onChange={(event) => setDueDate(event.target.value)}
              />
            </label>
            <label className="full-field">
              Description
              <input
                value={description}
                disabled={pending}
                maxLength={500}
                placeholder={selectedFee?.name || 'Invoice description'}
                onChange={(event) => setDescription(event.target.value)}
              />
            </label>
            <label className="full-field">
              Recipients
              <select
                value={selectionMode}
                disabled={pending}
                onChange={(event) => setSelectionMode(event.target.value as 'all' | 'subset')}
              >
                <option value="all">All eligible active enrollments in scope</option>
                <option value="subset">Select specific enrollments</option>
              </select>
            </label>
          </div>

          {selectionMode === 'subset' ? (
            <div className="managed-student-table-wrap" style={{ marginTop: 12, maxHeight: 220, overflow: 'auto' }}>
              <table className="managed-student-table finance-table">
                <thead>
                  <tr>
                    <th>Include</th>
                    <th>Student</th>
                    <th>Program</th>
                    <th>Period</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredEnrollments.length === 0 ? (
                    <tr>
                      <td colSpan={4}>No active enrollments match this fee program and filters.</td>
                    </tr>
                  ) : (
                    filteredEnrollments.map((item) => (
                      <tr key={item.id}>
                        <td>
                          <input
                            type="checkbox"
                            checked={selectedEnrollmentIds.includes(item.id)}
                            disabled={pending}
                            onChange={() => toggleEnrollment(item.id)}
                            aria-label={`Include ${item.studentName}`}
                          />
                        </td>
                        <td>
                          <strong>{item.studentName}</strong>
                          <div className="enrollment-id">{item.studentNumber}</div>
                        </td>
                        <td>{item.programCode}</td>
                        <td>
                          {item.academicYearName || 'Short Course'}
                          {item.semesterName ? ` · ${item.semesterName}` : ''}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          ) : null}

          <div className="modal-actions">
            <button type="button" className="outline-button" onClick={onClose} disabled={pending}>
              Cancel
            </button>
            <button type="submit" className="button" disabled={pending || activeFees.length === 0}>
              {pending ? 'Building preview…' : 'Preview'}
            </button>
          </div>
        </form>
      ) : null}

      {step === 'preview' && preview ? (
        <>
          <StatPreview preview={preview} />
          <div className="managed-student-table-wrap" style={{ marginTop: 12, maxHeight: 240, overflow: 'auto' }}>
            <table className="managed-student-table finance-table">
              <thead>
                <tr>
                  <th>Student</th>
                  <th>Program</th>
                  <th>Amount</th>
                </tr>
              </thead>
              <tbody>
                {preview.eligible.length === 0 ? (
                  <tr>
                    <td colSpan={3}>No eligible students. Review skipped reasons below.</td>
                  </tr>
                ) : (
                  preview.eligible.map((item) => (
                    <tr key={item.enrollmentId}>
                      <td>
                        <strong>{item.studentName}</strong>
                        <div className="enrollment-id">{item.studentNumber}</div>
                      </td>
                      <td>
                        {item.programCode}
                        {item.academicYearName ? ` · ${item.academicYearName}` : ''}
                        {item.semesterName ? ` · ${item.semesterName}` : ''}
                      </td>
                      <td>{formatMoney(item.amount, preview.currency)}</td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
          {preview.skipped.length > 0 ? (
            <div style={{ marginTop: 12 }}>
              <div className="eyebrow">Skipped ({preview.skippedCount})</div>
              <ul className="modal-muted" style={{ margin: '8px 0 0', paddingLeft: 18 }}>
                {preview.skipped.slice(0, 8).map((item) => (
                  <li key={`${item.enrollmentId}-${item.reason}`}>
                    {item.studentName || item.studentNumber || item.enrollmentId.slice(0, 8)} — {item.reason}
                  </li>
                ))}
                {preview.skipped.length > 8 ? (
                  <li>…and {preview.skipped.length - 8} more</li>
                ) : null}
              </ul>
            </div>
          ) : null}
          <div className="modal-actions">
            <button
              type="button"
              className="outline-button"
              disabled={pending}
              onClick={() => {
                setStep('configure')
                setPreview(null)
              }}
            >
              Back
            </button>
            <button
              type="button"
              className="button"
              disabled={pending || preview.eligibleCount === 0}
              onClick={handleConfirm}
            >
              Continue to confirm
            </button>
          </div>
        </>
      ) : null}

      {step === 'confirm' && preview ? (
        <>
          <Notice tone="success" className="provision-form-notice">
            Confirm creation of {preview.eligibleCount} invoice(s) totaling{' '}
            {formatMoney(preview.totalAmount, preview.currency)} for {preview.feeName}.
          </Notice>
          <p className="modal-muted">
            Amounts come from the fee structure. Active scholarships and discounts are applied
            automatically, so the final total can be lower than shown here; students fully covered get no
            invoice. No payments are created. Safe to retry: duplicates are skipped.
          </p>
          <div className="modal-actions">
            <button
              type="button"
              className="outline-button"
              disabled={pending}
              onClick={() => setStep('preview')}
            >
              Back
            </button>
            <button type="button" className="button" disabled={pending} onClick={handleGenerate}>
              {pending ? 'Generating…' : `Generate ${preview.eligibleCount} Invoice(s)`}
            </button>
          </div>
        </>
      ) : null}
    </Modal>
  )
}

function StatPreview({ preview }: { preview: InvoiceGenerationPreview }) {
  return (
    <div className="student-admin-stats" style={{ marginTop: 8 }}>
      <div>
        <div className="eyebrow">Eligible</div>
        <strong>{preview.eligibleCount}</strong>
      </div>
      <div>
        <div className="eyebrow">Skipped</div>
        <strong>{preview.skippedCount}</strong>
      </div>
      <div>
        <div className="eyebrow">Unit amount</div>
        <strong>{formatMoney(preview.amount, preview.currency)}</strong>
      </div>
      <div>
        <div className="eyebrow">Total to invoice</div>
        <strong>{formatMoney(preview.totalAmount, preview.currency)}</strong>
      </div>
    </div>
  )
}
