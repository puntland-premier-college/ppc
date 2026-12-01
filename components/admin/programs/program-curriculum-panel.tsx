'use client'

import { BookOpen } from 'lucide-react'
import { useRouter } from 'next/navigation'
import { useState, useTransition } from 'react'

import { AddProgramCourseModal } from '@/components/admin/programs/add-program-course-modal'
import { Notice } from '@/components/shared/notice'
import { StatusBadge } from '@/components/shared/status-badge'
import { removeProgramCourse } from '@/lib/admin/program-course-actions'
import type { AdminProgramCourse } from '@/lib/admin/program-courses'

export function ProgramCurriculumPanel({
  programId,
  items,
  catalog,
  unavailableMessage,
}: {
  programId: string
  items: AdminProgramCourse[]
  catalog: Array<{ id: string; code: string; title: string }>
  unavailableMessage?: string | null
}) {
  const router = useRouter()
  const [pending, startTransition] = useTransition()
  const [open, setOpen] = useState(false)
  const [notice, setNotice] = useState<{ text: string; tone: 'success' | 'error' } | null>(null)
  const [confirmId, setConfirmId] = useState<string | null>(null)

  function handleRemove(id: string) {
    const formData = new FormData()
    formData.set('id', id)
    startTransition(async () => {
      const result = await removeProgramCourse(formData)
      if (!result.ok) {
        setNotice({ tone: 'error', text: result.message })
        setConfirmId(null)
        return
      }
      setConfirmId(null)
      setNotice({ tone: 'success', text: result.message })
      router.refresh()
    })
  }

  return (
    <section className="structure-panel academic-structure-panel">
      <div className="structure-heading">
        <div>
          <div className="eyebrow">Program curriculum</div>
          <h2>Program → Courses (catalog membership)</h2>
          <p className="modal-muted">
            Courses listed here belong to this program. Creating an offering for a semester is separate.
          </p>
        </div>
        <button
          className="button"
          type="button"
          disabled={Boolean(unavailableMessage)}
          onClick={() => {
            setOpen(true)
            setNotice(null)
          }}
        >
          + Add Course
        </button>
      </div>
      {unavailableMessage ? <Notice tone="error">{unavailableMessage}</Notice> : null}
      {notice ? <Notice tone={notice.tone}>{notice.text}</Notice> : null}
      {!unavailableMessage && items.length ? (
        <div className="managed-student-table-wrap">
          <table className="managed-student-table">
            <caption className="sr-only">Program curriculum courses</caption>
            <thead>
              <tr>
                <th>Code</th>
                <th>Title</th>
                <th>Type</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              {items.map((item) => (
                <tr key={item.id}>
                  <td>
                    <strong>{item.courseCode}</strong>
                  </td>
                  <td>{item.courseTitle}</td>
                  <td>
                    <StatusBadge status={item.isRequired ? 'Active' : 'Draft'} />
                    <span className="sr-only">
                      {item.isRequired ? 'Required' : 'Elective'}
                    </span>
                    <span aria-hidden="true"> {item.isRequired ? 'Required' : 'Elective'}</span>
                  </td>
                  <td>
                    {confirmId === item.id ? (
                      <>
                        <button
                          className="text-link"
                          type="button"
                          disabled={pending}
                          onClick={() => handleRemove(item.id)}
                        >
                          Confirm remove
                        </button>
                        {' · '}
                        <button
                          className="text-link"
                          type="button"
                          disabled={pending}
                          onClick={() => setConfirmId(null)}
                        >
                          Cancel
                        </button>
                      </>
                    ) : (
                      <button
                        className="text-link"
                        type="button"
                        disabled={pending}
                        onClick={() => setConfirmId(item.id)}
                      >
                        Remove
                      </button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : null}
      {!unavailableMessage && !items.length ? (
        <div className="managed-student-empty compact">
          <BookOpen />
          <h2>No curriculum courses yet</h2>
          <p>Add catalog courses to this program. Offerings are managed under Courses / Semesters.</p>
        </div>
      ) : null}
      {open ? (
        <AddProgramCourseModal
          programId={programId}
          catalog={catalog}
          onClose={() => setOpen(false)}
          onSaved={(message) => {
            setOpen(false)
            setNotice({ tone: 'success', text: message })
            router.refresh()
          }}
        />
      ) : null}
    </section>
  )
}
