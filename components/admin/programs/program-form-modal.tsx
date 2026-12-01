'use client'

import { useRouter } from 'next/navigation'
import { useState, useTransition, type FormEvent } from 'react'

import { Modal } from '@/components/shared/modal'
import { Notice } from '@/components/shared/notice'
import { createProgram, updateProgram } from '@/lib/admin/program-actions'
import type { ProgramMutationResult } from '@/lib/admin/program-mutations'
import type { ProgramDepartmentOption } from '@/lib/admin/programs'
import type { Program } from '@/types'

export type ProgramFormSaveResult = Extract<ProgramMutationResult, { ok: true }>

export function ProgramFormModal({
  program,
  departments = [],
  onClose,
  onSaved,
}: {
  program?: Program
  departments?: ProgramDepartmentOption[]
  onClose: () => void
  onSaved: (result: ProgramFormSaveResult) => void
}) {
  const isEdit = Boolean(program)
  const router = useRouter()
  const [error, setError] = useState('')
  const [pending, startTransition] = useTransition()

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setError('')
    const formData = new FormData(event.currentTarget)

    startTransition(async () => {
      const result = isEdit ? await updateProgram(formData) : await createProgram(formData)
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
      className="program-form-modal"
      onClose={pending ? () => undefined : onClose}
      showClose={!pending}
    >
      <div className="eyebrow orange-text">Program management</div>
      <h2>{isEdit ? 'Edit Program' : 'Create Program'}</h2>
      {error ? (
        <Notice tone="error" className="provision-form-notice">
          {error}
        </Notice>
      ) : null}
      <form onSubmit={handleSubmit}>
        <div className="form-section-label">Basic Information</div>
        <div className="course-form-grid">
          <label>
            Program Name
            <input
              name="name"
              required
              disabled={pending}
              defaultValue={program?.name}
              placeholder="e.g. Bachelor of Computer Science"
            />
          </label>
          <label>
            Program Code
            <input
              name="code"
              required={!isEdit}
              readOnly={isEdit}
              disabled={pending}
              defaultValue={program?.code}
              placeholder="e.g. BCS"
              autoCapitalize="characters"
            />
            {isEdit ? (
              <span className="provision-password-hint">Program code cannot be changed after creation.</span>
            ) : null}
          </label>
          <label>
            Program Type
            <select name="programType" disabled={pending} defaultValue={program?.type || 'Bachelor Degree'}>
              <option>Bachelor Degree</option>
              <option>Diploma</option>
              <option>Short Course</option>
            </select>
          </label>
          <label>
            Duration
            <input
              name="duration"
              disabled={pending}
              defaultValue={program?.duration === '—' ? '' : program?.duration}
              placeholder="e.g. 4 Years"
            />
          </label>
          <label className="full-field">
            Description
            <textarea
              name="description"
              disabled={pending}
              defaultValue={program?.description || ''}
              placeholder="Describe the program and its learning outcomes."
            />
          </label>
          <label>
            Status
            <select name="status" disabled={pending} defaultValue={program?.status || 'Draft'}>
              <option>Draft</option>
              <option>Active</option>
              <option>Archived</option>
            </select>
          </label>
          <label>
            Department
            <select
              name="departmentId"
              disabled={pending}
              defaultValue={program?.departmentId || ''}
            >
              <option value="">Unassigned</option>
              {departments.map((item) => (
                <option key={item.id} value={item.id}>
                  {item.code} — {item.name}
                  {item.facultyCode ? ` (${item.facultyCode})` : ''}
                </option>
              ))}
            </select>
          </label>
        </div>
        <p className="modal-muted">
          Existing programs stay Unassigned until an admin selects an active department. Nothing is
          auto-assigned.
        </p>
        <div className="modal-actions">
          <button type="button" className="outline-button" disabled={pending} onClick={onClose}>
            Cancel
          </button>
          <button type="submit" className="button" disabled={pending}>
            {pending ? 'Saving…' : isEdit ? 'Save Changes' : 'Create Program'}
          </button>
        </div>
      </form>
    </Modal>
  )
}
