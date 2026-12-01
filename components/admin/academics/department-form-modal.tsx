'use client'

import { useRouter } from 'next/navigation'
import { useState, useTransition, type FormEvent } from 'react'

import { Modal } from '@/components/shared/modal'
import { Notice } from '@/components/shared/notice'
import {
  createDepartment,
  updateDepartment,
} from '@/lib/admin/department-actions'
import type {
  AdminDepartment,
  DepartmentFacultyOption,
} from '@/lib/admin/departments'

export function DepartmentFormModal({
  department,
  faculties,
  onClose,
  onSaved,
}: {
  department?: AdminDepartment
  faculties: DepartmentFacultyOption[]
  onClose: () => void
  onSaved: (message: string) => void
}) {
  const isEdit = Boolean(department)
  const router = useRouter()
  const [error, setError] = useState('')
  const [pending, startTransition] = useTransition()
  const activeFaculties = faculties.filter((item) => item.status === 'Active')

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setError('')
    const formData = new FormData(event.currentTarget)
    startTransition(async () => {
      const result = isEdit
        ? await updateDepartment(formData)
        : await createDepartment(formData)
      if (!result.ok) {
        setError(result.message)
        return
      }
      router.refresh()
      onSaved(result.message)
    })
  }

  return (
    <Modal className="program-form-modal" onClose={pending ? () => undefined : onClose} showClose={!pending}>
      <div className="eyebrow orange-text">Department management</div>
      <h2>{isEdit ? 'Edit Department' : 'Create Department'}</h2>
      {error ? (
        <Notice tone="error" className="provision-form-notice">
          {error}
        </Notice>
      ) : null}
      <form onSubmit={handleSubmit}>
        {isEdit ? <input type="hidden" name="id" value={department?.id} /> : null}
        <div className="course-form-grid">
          <label>
            Department Name
            <input name="name" required disabled={pending} defaultValue={department?.name} />
          </label>
          <label>
            Department Code
            <input
              name="code"
              required
              disabled={pending}
              defaultValue={department?.code}
              autoCapitalize="characters"
            />
          </label>
          <label>
            Faculty
            <select
              name="facultyId"
              required
              disabled={pending}
              defaultValue={department?.facultyId || ''}
            >
              <option value="">Select faculty</option>
              {activeFaculties.map((item) => (
                <option key={item.id} value={item.id}>
                  {item.code} — {item.name}
                </option>
              ))}
            </select>
          </label>
          <label>
            Status
            <select name="status" disabled={pending} defaultValue={department?.status || 'Active'}>
              <option>Active</option>
              <option>Inactive</option>
            </select>
          </label>
          <label className="full-width">
            Description
            <textarea
              name="description"
              disabled={pending}
              defaultValue={department?.description}
              rows={3}
            />
          </label>
        </div>
        <div className="modal-actions">
          <button className="outline-button" type="button" disabled={pending} onClick={onClose}>
            Cancel
          </button>
          <button className="button" type="submit" disabled={pending}>
            {pending ? 'Saving…' : isEdit ? 'Save Changes' : 'Create Department'}
          </button>
        </div>
      </form>
    </Modal>
  )
}
