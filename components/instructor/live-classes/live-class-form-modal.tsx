'use client'

import { useRouter } from 'next/navigation'
import { useState, useTransition, type FormEvent } from 'react'

import { Modal } from '@/components/shared/modal'
import { Notice } from '@/components/shared/notice'
import { createLiveClass, updateLiveClass } from '@/lib/live-classes/actions'
import { toTimeInputValue } from '@/lib/live-classes/format'
import type {
  LiveClassDetail,
  LiveClassListItem,
  LiveClassOfferingOption,
} from '@/types/live-class-live'

export function LiveClassFormModal({
  mode,
  offerings,
  liveClass,
  onClose,
}: {
  mode: 'create' | 'edit'
  offerings: LiveClassOfferingOption[]
  liveClass?: LiveClassDetail | LiveClassListItem
  onClose: () => void
}) {
  const router = useRouter()
  const [pending, startTransition] = useTransition()
  const [error, setError] = useState<string | null>(null)

  const onSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    const formData = new FormData(event.currentTarget)
    startTransition(async () => {
      setError(null)
      const result =
        mode === 'create'
          ? await createLiveClass(formData)
          : await updateLiveClass(formData)
      if (!result.ok) {
        setError(result.message)
        return
      }
      onClose()
      if (mode === 'create' && result.id) {
        router.push(`/instructor/live-classes/${result.id}`)
      } else {
        router.refresh()
      }
    })
  }

  return (
    <Modal className="live-modal" onClose={onClose} showClose closeOnBackdrop>
      <div className="eyebrow orange-text">Live class schedule</div>
      <h2>{mode === 'create' ? 'Schedule Live Class' : 'Edit Live Class'}</h2>
      {error ? <Notice tone="error">{error}</Notice> : null}

      <form className="course-form-grid" onSubmit={onSubmit}>
        {mode === 'edit' && liveClass ? (
          <input type="hidden" name="liveClassId" value={liveClass.id} />
        ) : null}

        {mode === 'create' ? (
          <label className="full-field">
            Course offering
            <select name="courseOfferingId" required defaultValue="">
              <option value="" disabled>
                Select offering
              </option>
              {offerings.map((o) => (
                <option key={o.id} value={o.id}>
                  {o.label}
                </option>
              ))}
            </select>
          </label>
        ) : (
          <label className="full-field">
            Course
            <input
              readOnly
              value={`${liveClass?.courseCode ?? ''} — ${liveClass?.courseName ?? ''}`}
            />
          </label>
        )}

        <label>
          Status
          <select name="status" defaultValue={liveClass?.status ?? 'scheduled'}>
            <option value="scheduled">Scheduled</option>
            <option value="live">Live</option>
            <option value="completed">Completed</option>
            <option value="cancelled">Cancelled</option>
          </select>
        </label>

        <label className="full-field">
          Class title
          <input name="title" required defaultValue={liveClass?.title ?? ''} />
        </label>

        <label>
          Date
          <input
            type="date"
            name="scheduledDate"
            required
            defaultValue={liveClass?.scheduledDate ?? ''}
          />
        </label>

        <label>
          Start time
          <input
            type="time"
            name="startTime"
            required
            defaultValue={toTimeInputValue(liveClass?.startTime) || '10:00'}
          />
        </label>

        <label>
          End time
          <input
            type="time"
            name="endTime"
            defaultValue={toTimeInputValue(liveClass?.endTime) || '11:00'}
          />
        </label>

        <label className="full-field">
          Meeting link
          <input
            name="meetUrl"
            type="url"
            placeholder="https://meet.google.com/..."
            defaultValue={liveClass?.meetUrl ?? ''}
          />
          <small>
            Optional. Students enrolled in this offering can join from their calendar when a link is
            provided.
          </small>
        </label>

        <div className="modal-actions full-field">
          <button type="button" className="outline-button" onClick={onClose} disabled={pending}>
            Cancel
          </button>
          <button type="submit" className="button" disabled={pending}>
            {pending
              ? 'Saving…'
              : mode === 'create'
                ? 'Schedule Class'
                : 'Save Class'}
          </button>
        </div>
      </form>
    </Modal>
  )
}
