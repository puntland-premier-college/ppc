'use client'

import { useMemo, useState, useTransition } from 'react'
import { useRouter } from 'next/navigation'

import { FeeFormModal } from '@/components/admin/finance/fee-form-modal'
import { FinanceSubNav } from '@/components/admin/finance/finance-subnav'
import { Modal } from '@/components/shared/modal'
import { Notice } from '@/components/shared/notice'
import { PageHeader } from '@/components/shared/page-header'
import { SearchInput } from '@/components/shared/search-input'
import { StatGrid } from '@/components/shared/stat-grid'
import { StatusBadge } from '@/components/shared/status-badge'
import { setFeeStructureStatus } from '@/lib/admin/fee-actions'
import type { FeeFormOptions } from '@/lib/admin/fee-shared'
import { formatMoney } from '@/lib/format'
import type { FeeStructure, FeeStructureStatus } from '@/types'

export function AdminFeeStructures({
  fees,
  options,
  loadError,
}: {
  fees: FeeStructure[]
  options: FeeFormOptions
  loadError?: string | null
}) {
  const router = useRouter()
  const [pending, startTransition] = useTransition()
  const [query, setQuery] = useState('')
  const [program, setProgram] = useState('All Programs')
  const [status, setStatus] = useState('All')
  const [modal, setModal] = useState<{ fee?: FeeStructure } | null>(null)
  const [statusAction, setStatusAction] = useState<{
    fee: FeeStructure
    next: FeeStructureStatus
    title: string
    body: string
  } | null>(null)
  const [notice, setNotice] = useState<{ text: string; tone: 'success' | 'error' } | null>(
    null,
  )

  const programFilterOptions = useMemo(() => {
    const names = new Set<string>()
    for (const item of options.programs) {
      if (item.name) names.add(item.name)
    }
    for (const item of fees) {
      if (item.programName) names.add(item.programName)
    }
    return Array.from(names).sort((a, b) => a.localeCompare(b))
  }, [fees, options.programs])

  const filtered = useMemo(
    () =>
      fees.filter((item) => {
        if (status !== 'All' && item.status !== status) return false
        if (program !== 'All Programs' && item.programName !== program) return false
        const haystack =
          `${item.name} ${item.id} ${item.programId} ${item.programName || ''} ${item.description || ''}`.toLowerCase()
        return haystack.includes(query.toLowerCase())
      }),
    [fees, query, program, status],
  )

  const stats = useMemo(() => {
    const active = fees.filter((item) => item.status === 'Active').length
    const inactive = fees.filter((item) => item.status === 'Inactive').length
    const archived = fees.filter((item) => item.status === 'Archived').length
    const programs = new Set(
      fees.map((item) => item.programUuid || item.programId).filter(Boolean),
    ).size
    return [
      { label: 'Total Fee Structures', value: String(fees.length) },
      { label: 'Active', value: String(active) },
      { label: 'Inactive / Archived', value: String(inactive + archived) },
      { label: 'Programs Covered', value: String(programs) },
    ]
  }, [fees])

  function clearFilters() {
    setQuery('')
    setProgram('All Programs')
    setStatus('All')
  }

  function openStatusConfirm(fee: FeeStructure) {
    if (fee.status === 'Active') {
      setStatusAction({
        fee,
        next: 'Inactive',
        title: 'Deactivate this fee structure?',
        body: `${fee.name} will no longer be available for new invoices.`,
      })
      return
    }
    setStatusAction({
      fee,
      next: 'Active',
      title: 'Activate this fee structure?',
      body: `${fee.name} will be marked Active.`,
    })
  }

  function handleStatusConfirm() {
    if (!statusAction) return
    const formData = new FormData()
    formData.set('id', statusAction.fee.id)
    formData.set('status', statusAction.next)

    startTransition(async () => {
      const result = await setFeeStructureStatus(formData)
      if (!result.ok) {
        setNotice({ tone: 'error', text: result.message })
        setStatusAction(null)
        return
      }
      setStatusAction(null)
      setNotice({ tone: 'success', text: result.message })
      router.refresh()
    })
  }

  return (
    <>
      <section className="dashboard-content finance-admin-page">
        <PageHeader
          className="admin-page-header"
          eyebrow="Finance administration"
          title="Fee Structures"
          description="Manage tuition and other fees for PPC programs."
        >
          <button
            type="button"
            className="button"
            onClick={() => {
              setModal({})
              setNotice(null)
            }}
          >
            + New Fee
          </button>
        </PageHeader>
        <FinanceSubNav />
        {loadError ? <Notice tone="error">{loadError}</Notice> : null}
        {notice ? <Notice tone={notice.tone}>{notice.text}</Notice> : null}
        <StatGrid className="student-admin-stats" items={stats} />
        <div className="admin-student-filters">
          <SearchInput
            value={query}
            onChange={setQuery}
            placeholder="Search fee, program, or description"
            label="Search fees"
          />
          <select
            aria-label="Filter by program"
            value={program}
            onChange={(event) => setProgram(event.target.value)}
          >
            <option>All Programs</option>
            {programFilterOptions.map((item) => (
              <option key={item}>{item}</option>
            ))}
          </select>
          <select
            aria-label="Filter by status"
            value={status}
            onChange={(event) => setStatus(event.target.value)}
          >
            <option value="All">All</option>
            <option value="Active">Active</option>
            <option value="Inactive">Inactive</option>
            <option value="Archived">Archived</option>
          </select>
          <button type="button" className="outline-button" onClick={clearFilters}>
            Clear Filters
          </button>
        </div>
        <div className="managed-student-table-wrap">
          <table className="managed-student-table finance-table">
            <thead>
              <tr>
                <th>Fee</th>
                <th>Program</th>
                <th>Amount</th>
                <th>Currency</th>
                <th>Status</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              {filtered.length === 0 ? (
                <tr>
                  <td colSpan={6}>
                    {loadError
                      ? 'Fee structures are unavailable until Cloud grants are applied.'
                      : fees.length === 0
                        ? 'No fee structures yet. Create the first fee structure for a program.'
                        : 'No fee structures match the current filters.'}
                  </td>
                </tr>
              ) : (
                filtered.map((fee) => (
                  <tr key={fee.id}>
                    <td>
                      <strong>{fee.name}</strong>
                      <div className="enrollment-id">
                        {fee.id.slice(0, 8)}…
                        {fee.description ? ` · ${fee.description}` : ''}
                      </div>
                    </td>
                    <td>
                      <strong>{fee.programName || '—'}</strong>
                      <div className="enrollment-id">{fee.programId}</div>
                    </td>
                    <td>{formatMoney(fee.amount, fee.currency)}</td>
                    <td>{fee.currency}</td>
                    <td>
                      <StatusBadge status={fee.status} />
                    </td>
                    <td>
                      <button
                        type="button"
                        className="text-link"
                        onClick={() => {
                          setModal({ fee })
                          setNotice(null)
                        }}
                      >
                        Edit
                      </button>
                      {fee.status !== 'Archived' ? (
                        <button
                          type="button"
                          className="text-link"
                          disabled={pending}
                          onClick={() => openStatusConfirm(fee)}
                        >
                          {fee.status === 'Active' ? 'Deactivate' : 'Activate'}
                        </button>
                      ) : null}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </section>

      {modal ? (
        <FeeFormModal
          fee={modal.fee}
          options={options}
          onClose={() => setModal(null)}
          onSaved={(result) => {
            setModal(null)
            setNotice({ tone: 'success', text: result.message })
          }}
        />
      ) : null}

      {statusAction ? (
        <Modal
          className="admin-course-form"
          onClose={pending ? () => undefined : () => setStatusAction(null)}
          showClose={!pending}
          labelledBy="fee-status-title"
        >
          <div className="eyebrow orange-text">Confirm status change</div>
          <h2 id="fee-status-title">{statusAction.title}</h2>
          <p>{statusAction.body}</p>
          <div className="modal-actions">
            <button
              type="button"
              className="outline-button"
              disabled={pending}
              onClick={() => setStatusAction(null)}
            >
              Cancel
            </button>
            <button
              type="button"
              className="button"
              disabled={pending}
              onClick={handleStatusConfirm}
            >
              {pending ? 'Updating…' : 'Confirm'}
            </button>
          </div>
        </Modal>
      ) : null}
    </>
  )
}
