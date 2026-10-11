'use client'

import { useMemo, useState } from 'react'

import { FinanceSubNav } from '@/components/admin/finance/finance-subnav'
import { Modal } from '@/components/shared/modal'
import { Notice } from '@/components/shared/notice'
import { PageHeader } from '@/components/shared/page-header'
import { SearchInput } from '@/components/shared/search-input'
import { StatGrid } from '@/components/shared/stat-grid'
import { StatusBadge } from '@/components/shared/status-badge'
import { feeStructures as seedFees } from '@/data/fee-structures'
import { programs } from '@/data/programs'
import { resolveProgramName, resolveSemesterName, resolveYearName } from '@/data/resolve'
import { formatMoney } from '@/lib/format'
import type { FeeStructure, FeeStructureStatus, FeeType } from '@/types'

export function AdminFeeStructures() {
  const [rows, setRows] = useState(() => seedFees.map((item) => ({ ...item })))
  const [query, setQuery] = useState('')
  const [modal, setModal] = useState(false)
  const [editing, setEditing] = useState<FeeStructure | null>(null)
  const [notice, setNotice] = useState('')

  const filtered = rows.filter((item) =>
    `${item.name} ${item.id} ${resolveProgramName(item.programId)} ${item.feeType}`.toLowerCase().includes(query.toLowerCase()),
  )

  const stats = useMemo(
    () => ({
      total: rows.length,
      active: rows.filter((item) => item.status === 'Active').length,
      programs: new Set(rows.map((item) => item.programId)).size,
      scheduled: rows.filter((item) => item.status === 'Scheduled').length,
    }),
    [rows],
  )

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
              setEditing(null)
              setModal(true)
              setNotice('')
            }}
          >
            + New Fee
          </button>
        </PageHeader>
        <FinanceSubNav />
        {notice && <Notice>{notice}</Notice>}
        <StatGrid
          className="student-admin-stats"
          items={[
            { label: 'Total Fee Structures', value: String(stats.total) },
            { label: 'Active', value: String(stats.active) },
            { label: 'Programs Covered', value: String(stats.programs) },
            { label: 'Upcoming Changes', value: String(stats.scheduled) },
          ]}
        />
        <div className="admin-student-filters">
          <SearchInput value={query} onChange={setQuery} placeholder="Search fee, program, or type" label="Search fees" />
        </div>
        <div className="managed-student-table-wrap">
          <table className="managed-student-table finance-table">
            <thead>
              <tr>
                <th>Fee</th>
                <th>Program</th>
                <th>Academic Year</th>
                <th>Semester</th>
                <th>Amount</th>
                <th>Currency</th>
                <th>Due Date</th>
                <th>Status</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              {filtered.map((fee) => (
                <tr key={fee.id}>
                  <td>
                    <strong>{fee.name}</strong>
                    <div className="enrollment-id">{fee.id} · {fee.feeType}</div>
                  </td>
                  <td>{resolveProgramName(fee.programId)}</td>
                  <td>{resolveYearName(fee.academicYearId)}</td>
                  <td>{resolveSemesterName(fee.semesterId)}</td>
                  <td>{formatMoney(fee.amount)}</td>
                  <td>{fee.currency}</td>
                  <td>{fee.dueDate}</td>
                  <td>
                    <StatusBadge status={fee.status} />
                  </td>
                  <td>
                    <button
                      type="button"
                      className="text-link"
                      onClick={() => {
                        setEditing(fee)
                        setModal(true)
                      }}
                    >
                      Edit
                    </button>
                    <button
                      type="button"
                      className="text-link"
                      onClick={() => {
                        const copy: FeeStructure = {
                          ...fee,
                          id: `FEE-2026-${String(rows.length + 1).padStart(3, '0')}`,
                          name: `${fee.name} (Copy)`,
                          status: 'Scheduled',
                        }
                        setRows((current) => [...current, copy])
                        setNotice(`Duplicated ${fee.id} as ${copy.id} (mock).`)
                      }}
                    >
                      Duplicate
                    </button>
                    <button
                      type="button"
                      className="text-link"
                      onClick={() => {
                        setRows((current) =>
                          current.map((item) =>
                            item.id === fee.id ? { ...item, status: item.status === 'Active' ? 'Inactive' : 'Active' } : item,
                          ),
                        )
                        setNotice(`Updated status for ${fee.id} (mock).`)
                      }}
                    >
                      {fee.status === 'Active' ? 'Deactivate' : 'Activate'}
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
      {modal && (
        <FeeFormModal
          fee={editing}
          onClose={() => setModal(false)}
          onSave={(fee) => {
            setRows((current) => {
              const exists = current.some((item) => item.id === fee.id)
              return exists ? current.map((item) => (item.id === fee.id ? fee : item)) : [...current, fee]
            })
            setModal(false)
            setNotice(`${editing ? 'Updated' : 'Saved'} ${fee.id} (mock only).`)
          }}
        />
      )}
    </>
  )
}

function FeeFormModal({
  fee,
  onClose,
  onSave,
}: {
  fee: FeeStructure | null
  onClose: () => void
  onSave: (fee: FeeStructure) => void
}) {
  const [name, setName] = useState(fee?.name ?? 'Tuition Fee')
  const [feeType, setFeeType] = useState<FeeType>(fee?.feeType ?? 'Tuition')
  const [programId, setProgramId] = useState(fee?.programId ?? 'BCS')
  const [amount, setAmount] = useState(String(fee?.amount ?? 300))
  const [dueDate, setDueDate] = useState(fee?.dueDate ?? '15 Oct 2026')
  const [status, setStatus] = useState<FeeStructureStatus>(fee?.status ?? 'Active')

  return (
    <Modal className="admin-course-form" onClose={onClose} showClose labelledBy="fee-form-title">
      <div className="eyebrow orange-text">Fee structure</div>
      <h2 id="fee-form-title">{fee ? 'Edit Fee' : 'Create Fee Structure'}</h2>
      <div className="course-form-grid">
        <label>
          Fee Name
          <input value={name} onChange={(event) => setName(event.target.value)} />
        </label>
        <label>
          Fee Type
          <select value={feeType} onChange={(event) => setFeeType(event.target.value as FeeType)}>
            {['Tuition', 'Registration', 'Examination', 'Certificate', 'Other'].map((item) => (
              <option key={item}>{item}</option>
            ))}
          </select>
        </label>
        <label>
          Program
          <select value={programId} onChange={(event) => setProgramId(event.target.value)}>
            {programs.map((item) => (
              <option key={item.code} value={item.code}>
                {item.name}
              </option>
            ))}
          </select>
        </label>
        <label>
          Academic Year
          <select defaultValue={fee?.academicYearId || 'Year 1'}>
            <option>Year 1</option>
            <option>Year 2</option>
            <option>Year 3</option>
            <option>Year 4</option>
          </select>
        </label>
        <label>
          Semester
          <select defaultValue="Semester 1">
            <option>Semester 1</option>
            <option>Semester 2</option>
          </select>
        </label>
        <label>
          Amount
          <input type="number" min={0} step="0.01" value={amount} onChange={(event) => setAmount(event.target.value)} />
        </label>
        <label>
          Currency
          <select defaultValue="USD">
            <option>USD</option>
          </select>
        </label>
        <label>
          Due Date
          <input value={dueDate} onChange={(event) => setDueDate(event.target.value)} />
        </label>
        <label>
          Status
          <select value={status} onChange={(event) => setStatus(event.target.value as FeeStructureStatus)}>
            <option>Active</option>
            <option>Inactive</option>
            <option>Scheduled</option>
          </select>
        </label>
      </div>
      <div className="modal-actions">
        <button type="button" className="outline-button" onClick={onClose}>
          Cancel
        </button>
        <button
          type="button"
          className="button"
          onClick={() =>
            onSave({
              id: fee?.id ?? `FEE-2026-${String(Date.now()).slice(-3)}`,
              name,
              feeType,
              programId,
              academicYearId: fee?.academicYearId ?? `${programId}-Y1`,
              semesterId: fee?.semesterId ?? `${programId}-Y1-S1`,
              amount: Number(amount) || 0,
              currency: 'USD',
              dueDate,
              status,
            })
          }
        >
          Save Fee
        </button>
      </div>
    </Modal>
  )
}
