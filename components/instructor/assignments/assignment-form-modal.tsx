'use client'

import { useRouter } from 'next/navigation'
import { useEffect, useState, useTransition, type FormEvent } from 'react'

import { Modal } from '@/components/shared/modal'
import { Notice } from '@/components/shared/notice'
import {
  createAssignment,
  updateAssignment,
  uploadAssignmentAttachmentAction,
  deleteAssignmentAttachmentAction,
} from '@/lib/assignments/actions'
import { toEatDateTimeLocalValue } from '@/lib/timezone/somalia'
import type {
  AssignmentAttachmentView,
  AssignmentDetail,
  InstructorOfferingOption,
} from '@/types/assignment-live'

/** datetime-local values are Africa/Mogadishu wall-clock (not browser local). */
function toLocalInputValue(iso: string | null): string {
  return toEatDateTimeLocalValue(iso)
}

export function AssignmentFormModal({
  mode,
  offerings,
  assignment,
  onClose,
}: {
  mode: 'create' | 'edit'
  offerings: InstructorOfferingOption[]
  assignment?: AssignmentDetail
  onClose: () => void
}) {
  const router = useRouter()
  const [pending, startTransition] = useTransition()
  const [error, setError] = useState<string | null>(null)
  const [uploadNotice, setUploadNotice] = useState<string | null>(null)
  const [attachments, setAttachments] = useState<AssignmentAttachmentView[]>(
    assignment?.attachments ?? [],
  )

  useEffect(() => {
    setAttachments(assignment?.attachments ?? [])
  }, [assignment?.attachments])

  const onSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    const formData = new FormData(event.currentTarget)
    const createFiles =
      mode === 'create'
        ? formData
            .getAll('createFiles')
            .filter((entry): entry is File => entry instanceof File && entry.size > 0)
        : []
    startTransition(async () => {
      setError(null)
      setUploadNotice(null)
      const result =
        mode === 'create'
          ? await createAssignment(formData)
          : await updateAssignment(formData)
      if (!result.ok) {
        setError(result.message)
        return
      }

      if (mode === 'create' && result.id && createFiles.length > 0) {
        let uploadFailures = 0
        for (const file of createFiles) {
          const uploadData = new FormData()
          uploadData.set('assignmentId', result.id)
          uploadData.set('file', file)
          const uploaded = await uploadAssignmentAttachmentAction(uploadData)
          if (!uploaded.ok) uploadFailures += 1
        }
        if (uploadFailures > 0) {
          setError(
            `Assignment created, but ${uploadFailures} attachment(s) failed to upload. Open the assignment to retry.`,
          )
          router.push(`/instructor/assignments/${result.id}`)
          return
        }
        setUploadNotice('Assignment created with attachments.')
      }

      onClose()
      if (mode === 'create' && result.id) {
        router.push(`/instructor/assignments/${result.id}`)
      } else {
        router.refresh()
      }
    })
  }

  const onUpload = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (!assignment?.id) return
    const form = event.currentTarget
    const formData = new FormData(form)
    formData.set('assignmentId', assignment.id)
    startTransition(async () => {
      setUploadNotice(null)
      setError(null)
      const result = await uploadAssignmentAttachmentAction(formData)
      if (!result.ok) {
        setError(result.message)
        return
      }
      setUploadNotice('Attachment uploaded.')
      form.reset()
      router.refresh()
    })
  }

  const onDeleteAttachment = (attachmentId: string) => {
    if (!confirm('Remove this attachment?')) return
    const formData = new FormData()
    formData.set('attachmentId', attachmentId)
    startTransition(async () => {
      setError(null)
      const result = await deleteAssignmentAttachmentAction(formData)
      if (!result.ok) {
        setError(result.message)
        return
      }
      setAttachments((prev) => prev.filter((a) => a.id !== attachmentId))
      router.refresh()
    })
  }

  return (
    <Modal className="assignment-modal" onClose={onClose} showClose closeOnBackdrop>
      <div className="eyebrow orange-text">Assignment setup</div>
      <h2>{mode === 'create' ? 'Create Assignment' : 'Edit Assignment'}</h2>
      {error ? <Notice tone="error">{error}</Notice> : null}
      {uploadNotice ? <Notice tone="success">{uploadNotice}</Notice> : null}

      <form className="course-form-grid" onSubmit={onSubmit}>
        {mode === 'edit' && assignment ? (
          <input type="hidden" name="assignmentId" value={assignment.id} />
        ) : null}

        <label className="full-field">
          Assignment title
          <input name="title" required defaultValue={assignment?.title ?? ''} />
        </label>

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
              value={`${assignment?.courseCode ?? ''} — ${assignment?.courseName ?? ''}`}
            />
          </label>
        )}

        <label>
          Submission type
          <select
            name="submissionType"
            defaultValue={assignment?.submissionType ?? 'text'}
          >
            <option value="text">Text</option>
            <option value="file">File upload</option>
            <option value="file_and_text">File + text</option>
          </select>
        </label>

        <label>
          Status
          <select name="status" defaultValue={assignment?.status ?? 'draft'}>
            <option value="draft">Draft</option>
            <option value="published">Published</option>
            <option value="closed">Closed</option>
            <option value="archived">Archived</option>
          </select>
        </label>

        <label className="full-field">
          Description / Instructions
          <textarea
            name="description"
            rows={5}
            defaultValue={assignment?.description ?? ''}
            placeholder="Instructions for students"
          />
        </label>

        <label>
          Maximum score
          <input
            type="number"
            name="maxScore"
            min={1}
            step="0.01"
            required
            defaultValue={assignment?.maxScore ?? 100}
          />
        </label>

        <label>
          Max attempts (optional)
          <input
            type="number"
            name="maxAttempts"
            min={1}
            defaultValue={assignment?.maxAttempts ?? ''}
            placeholder="Unlimited"
          />
        </label>

        <label>
          Available from
          <input
            type="datetime-local"
            name="availableFrom"
            defaultValue={toLocalInputValue(assignment?.availableFrom ?? null)}
          />
        </label>

        <label>
          Due date
          <input
            type="datetime-local"
            name="dueDate"
            defaultValue={toLocalInputValue(assignment?.dueDate ?? null)}
          />
        </label>

        <label>
          Late submissions
          <select
            name="allowLateSubmissions"
            defaultValue={assignment?.allowLateSubmissions ? 'true' : 'false'}
          >
            <option value="false">Do not allow</option>
            <option value="true">Allow</option>
          </select>
        </label>

        {mode === 'create' ? (
          <label className="full-field">
            Attachments (optional)
            <input type="file" name="createFiles" multiple />
          </label>
        ) : null}

        <div className="modal-actions full-field">
          <button type="button" className="outline-button" onClick={onClose} disabled={pending}>
            Cancel
          </button>
          <button type="submit" className="button" disabled={pending}>
            {pending ? 'Saving…' : mode === 'create' ? 'Create Assignment' : 'Save Assignment'}
          </button>
        </div>
      </form>

      {mode === 'edit' && assignment ? (
        <div className="assignment-detail-panel" style={{ marginTop: 16 }}>
          <div className="eyebrow">Attachments</div>
          <h3>Instructor files</h3>
          {attachments.length === 0 ? (
            <p className="modal-muted">No attachments yet.</p>
          ) : (
            <ul>
              {attachments.map((file) => (
                <li key={file.id}>
                  {file.fileName}{' '}
                  <button
                    type="button"
                    className="text-link"
                    disabled={pending}
                    onClick={() => onDeleteAttachment(file.id)}
                  >
                    Remove
                  </button>
                </li>
              ))}
            </ul>
          )}
          <form onSubmit={onUpload} style={{ marginTop: 12 }}>
            <label>
              Upload attachment
              <input type="file" name="file" required />
            </label>
            <button type="submit" className="outline-button" disabled={pending}>
              {pending ? 'Uploading…' : 'Upload'}
            </button>
          </form>
          <p className="modal-muted">
            PDF, Office, images, text, and ZIP up to 20 MB. Existing attachments are kept when you
            save assignment details.
          </p>
        </div>
      ) : (
        <p className="modal-muted">
          You can attach files now, or add more after the assignment is created.
        </p>
      )}
    </Modal>
  )
}
