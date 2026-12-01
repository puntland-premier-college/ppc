'use client'

import { useRouter } from 'next/navigation'
import { useState, useTransition, type FormEvent } from 'react'

import { Modal } from '@/components/shared/modal'
import { Notice } from '@/components/shared/notice'
import { createFaculty, updateFaculty } from '@/lib/admin/faculty-actions'
import type { AdminFaculty } from '@/lib/admin/faculties'

export function FacultyFormModal({
  faculty,
  onClose,
  onSaved,
}: {
  faculty?: AdminFaculty
  onClose: () => void
  onSaved: (message: string) => void
}) {
  const isEdit = Boolean(faculty)
  const router = useRouter()
  const [error, setError] = useState('')
  const [pending, startTransition] = useTransition()

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setError('')
    const formData = new FormData(event.currentTarget)
    startTransition(async () => {
      const result = isEdit ? await updateFaculty(formData) : await createFaculty(formData)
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
      <div className="eyebrow orange-text">Faculty management</div>
      <h2>{isEdit ? 'Edit Faculty' : 'Create Faculty'}</h2>
      {error ? (
        <Notice tone="error" className="provision-form-notice">
          {error}
        </Notice>
      ) : null}
      <form onSubmit={handleSubmit}>
        {isEdit ? <input type="hidden" name="id" value={faculty?.id} /> : null}
        <div className="course-form-grid">
          <label>
            Faculty Name
            <input name="name" required disabled={pending} defaultValue={faculty?.name} />
          </label>
          <label>
            Faculty Code
            <input
              name="code"
              required
              disabled={pending}
              defaultValue={faculty?.code}
              autoCapitalize="characters"
            />
          </label>
          <label>
            Status
            <select name="status" disabled={pending} defaultValue={faculty?.status || 'Active'}>
              <option>Active</option>
              <option>Inactive</option>
            </select>
          </label>
          <label className="full-width">
            Description
            <textarea name="description" disabled={pending} defaultValue={faculty?.description} rows={3} />
          </label>
        </div>
        <div className="modal-actions">
          <button className="outline-button" type="button" disabled={pending} onClick={onClose}>
            Cancel
          </button>
          <button className="button" type="submit" disabled={pending}>
            {pending ? 'Saving…' : isEdit ? 'Save Changes' : 'Create Faculty'}
          </button>
        </div>
      </form>
    </Modal>
  )
}
