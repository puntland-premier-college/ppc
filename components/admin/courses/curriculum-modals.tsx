'use client'

import { useRouter } from 'next/navigation'
import { useMemo, useState, useTransition, type FormEvent } from 'react'

import { Modal } from '@/components/shared/modal'
import { Notice } from '@/components/shared/notice'
import {
  addCurriculumCourse,
  removeCurriculumCourse,
  updateCurriculumPlacement,
} from '@/lib/admin/curriculum-actions'
import {
  CURRICULUM_COURSE_TYPES,
  semesterLabel,
  type CurriculumItem,
} from '@/lib/admin/curriculum-shared'

type Saved = (message: string) => void

function SemesterSelect({
  count,
  value,
  onChange,
  allowNone,
  disabled,
}: {
  count: number
  value: string
  onChange: (value: string) => void
  allowNone?: boolean
  disabled?: boolean
}) {
  return (
    <select
      id="cur-semester"
      name="semesterNumber"
      value={value}
      disabled={disabled}
      onChange={(e) => onChange(e.target.value)}
      required={!allowNone}
    >
      {allowNone ? <option value="">Not placed yet</option> : null}
      {Array.from({ length: count }, (_, i) => i + 1).map((n) => (
        <option key={n} value={String(n)}>
          {semesterLabel(n)}
        </option>
      ))}
    </select>
  )
}

function TypeAndRequired({
  type,
  onType,
  required,
  onRequired,
  disabled,
}: {
  type: string
  onType: (value: string) => void
  required: boolean
  onRequired: (value: boolean) => void
  disabled?: boolean
}) {
  return (
    <div className="curriculum-form-row">
      <label className="curriculum-field">
        <span>Course type</span>
        <select name="courseType" value={type} disabled={disabled} onChange={(e) => onType(e.target.value)}>
          {CURRICULUM_COURSE_TYPES.map((t) => (
            <option key={t.value} value={t.value}>
              {t.label}
            </option>
          ))}
        </select>
      </label>
      <label className="curriculum-check">
        <input
          type="checkbox"
          checked={required}
          disabled={disabled}
          onChange={(e) => onRequired(e.target.checked)}
        />
        <span>Required for this program</span>
      </label>
    </div>
  )
}

/** Adds an existing master course, or a brand-new one, to a semester of this program. */
export function AddCurriculumCourseModal({
  programId,
  programName,
  semesterCount,
  initialSemester,
  catalog,
  onClose,
  onSaved,
}: {
  programId: string
  programName: string
  semesterCount: number
  initialSemester: number
  catalog: Array<{ id: string; code: string; title: string; credits: number | null }>
  onClose: () => void
  onSaved: Saved
}) {
  const router = useRouter()
  const [pending, startTransition] = useTransition()
  const [error, setError] = useState('')
  const [mode, setMode] = useState<'existing' | 'new'>(catalog.length ? 'existing' : 'new')
  const [semester, setSemester] = useState(String(initialSemester))
  const [type, setType] = useState('core')
  const [required, setRequired] = useState(true)
  const [filter, setFilter] = useState('')
  const [courseId, setCourseId] = useState('')

  const options = useMemo(() => {
    const q = filter.trim().toLowerCase()
    return q ? catalog.filter((c) => `${c.code} ${c.title}`.toLowerCase().includes(q)) : catalog
  }, [catalog, filter])

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setError('')
    const fd = new FormData(event.currentTarget)
    fd.set('programId', programId)
    fd.set('mode', mode)
    fd.set('semesterNumber', semester)
    fd.set('courseType', type)
    fd.set('isRequired', required ? 'true' : 'false')
    if (mode === 'existing') fd.set('courseId', courseId)
    startTransition(async () => {
      const result = await addCurriculumCourse(fd)
      if (!result.ok) {
        setError(result.message)
        return
      }
      router.refresh()
      onSaved(result.message)
    })
  }

  return (
    <Modal onClose={pending ? () => undefined : onClose} showClose={!pending} labelledBy="cur-add-title">
      <div className="eyebrow orange-text">Curriculum</div>
      <h2 id="cur-add-title">Add Course</h2>
      <p className="modal-muted">
        Add a course to <strong>{programName}</strong>. A course can belong to several programs without being copied.
      </p>
      {error ? <Notice tone="error">{error}</Notice> : null}
      <form className="curriculum-form" onSubmit={submit}>
        <div className="curriculum-segmented" role="tablist" aria-label="Course source">
          <button
            type="button"
            role="tab"
            aria-selected={mode === 'existing'}
            className={mode === 'existing' ? 'is-selected' : undefined}
            disabled={pending || !catalog.length}
            onClick={() => setMode('existing')}
          >
            Existing course
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={mode === 'new'}
            className={mode === 'new' ? 'is-selected' : undefined}
            disabled={pending}
            onClick={() => setMode('new')}
          >
            New course
          </button>
        </div>

        <label className="curriculum-field">
          <span>Semester</span>
          <SemesterSelect count={semesterCount} value={semester} onChange={setSemester} disabled={pending} />
        </label>

        {mode === 'existing' ? (
          <>
            <label className="curriculum-field">
              <span>Find a course</span>
              <input
                type="search"
                value={filter}
                disabled={pending}
                onChange={(e) => setFilter(e.target.value)}
                placeholder="Type a code or title"
              />
            </label>
            <label className="curriculum-field">
              <span>Course</span>
              <select
                value={courseId}
                required
                disabled={pending}
                onChange={(e) => setCourseId(e.target.value)}
                size={Math.min(6, Math.max(3, options.length))}
              >
                {options.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.code} · {c.title}
                    {c.credits != null ? ` (${c.credits} cr)` : ''}
                  </option>
                ))}
              </select>
              {!options.length ? <small className="modal-muted">No active courses match.</small> : null}
            </label>
          </>
        ) : (
          <div className="curriculum-form-row three">
            <label className="curriculum-field">
              <span>Course code</span>
              <input name="code" required disabled={pending} placeholder="e.g. DN134" autoComplete="off" />
            </label>
            <label className="curriculum-field grow">
              <span>Course title</span>
              <input name="title" required minLength={2} disabled={pending} placeholder="e.g. Community Nursing" />
            </label>
            <label className="curriculum-field">
              <span>Credit hours</span>
              <input name="credits" type="number" min="0.5" max="60" step="0.5" required disabled={pending} />
            </label>
          </div>
        )}

        <TypeAndRequired
          type={type}
          onType={setType}
          required={required}
          onRequired={setRequired}
          disabled={pending}
        />

        <div className="modal-actions">
          <button className="outline-button" type="button" disabled={pending} onClick={onClose}>
            Cancel
          </button>
          <button className="button" type="submit" disabled={pending || (mode === 'existing' && !courseId)}>
            {pending ? 'Saving…' : 'Add Course'}
          </button>
        </div>
      </form>
    </Modal>
  )
}

/** Edits where and how a course sits in this program (semester, type, required). */
export function EditPlacementModal({
  item,
  semesterCount,
  onEditMaster,
  onClose,
  onSaved,
}: {
  item: CurriculumItem
  semesterCount: number
  onEditMaster: (() => void) | null
  onClose: () => void
  onSaved: Saved
}) {
  const router = useRouter()
  const [pending, startTransition] = useTransition()
  const [error, setError] = useState('')
  const [semester, setSemester] = useState(item.semesterNumber ? String(item.semesterNumber) : '')
  const [type, setType] = useState<string>(item.courseType)
  const [required, setRequired] = useState(item.isRequired)

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setError('')
    const fd = new FormData()
    fd.set('programCourseId', item.id)
    fd.set('semesterNumber', semester)
    fd.set('courseType', type)
    fd.set('isRequired', required ? 'true' : 'false')
    startTransition(async () => {
      const result = await updateCurriculumPlacement(fd)
      if (!result.ok) {
        setError(result.message)
        return
      }
      router.refresh()
      onSaved(result.message)
    })
  }

  return (
    <Modal onClose={pending ? () => undefined : onClose} showClose={!pending} labelledBy="cur-edit-title">
      <div className="eyebrow orange-text">Curriculum</div>
      <h2 id="cur-edit-title">Edit {item.code}</h2>
      <p className="modal-muted">
        {item.title}
        {item.credits != null ? ` · ${item.credits} credit hours` : ''}
      </p>
      {error ? <Notice tone="error">{error}</Notice> : null}
      <form className="curriculum-form" onSubmit={submit}>
        <label className="curriculum-field">
          <span>Semester</span>
          <SemesterSelect
            count={Math.max(semesterCount, item.semesterNumber ?? 0)}
            value={semester}
            onChange={setSemester}
            allowNone
            disabled={pending}
          />
        </label>
        <TypeAndRequired
          type={type}
          onType={setType}
          required={required}
          onRequired={setRequired}
          disabled={pending}
        />
        {onEditMaster ? (
          <p className="curriculum-master-hint">
            Code, title, credits and status belong to the course itself and change it in every program.{' '}
            <button type="button" className="text-link" disabled={pending} onClick={onEditMaster}>
              Edit course details
            </button>
          </p>
        ) : null}
        <div className="modal-actions">
          <button className="outline-button" type="button" disabled={pending} onClick={onClose}>
            Cancel
          </button>
          <button className="button" type="submit" disabled={pending}>
            {pending ? 'Saving…' : 'Save Changes'}
          </button>
        </div>
      </form>
    </Modal>
  )
}

/** Confirms removing a course from this program only. */
export function RemoveCurriculumCourseModal({
  item,
  programName,
  onClose,
  onSaved,
}: {
  item: CurriculumItem
  programName: string
  onClose: () => void
  onSaved: Saved
}) {
  const router = useRouter()
  const [pending, startTransition] = useTransition()
  const [error, setError] = useState('')

  function remove() {
    setError('')
    const fd = new FormData()
    fd.set('programCourseId', item.id)
    startTransition(async () => {
      const result = await removeCurriculumCourse(fd)
      if (!result.ok) {
        setError(result.message)
        return
      }
      router.refresh()
      onSaved(result.message)
    })
  }

  return (
    <Modal onClose={pending ? () => undefined : onClose} showClose={!pending} labelledBy="cur-remove-title">
      <div className="eyebrow orange-text">Curriculum</div>
      <h2 id="cur-remove-title">Remove {item.code} from this program?</h2>
      <p className="modal-muted">
        {item.title} will no longer be part of the {programName} curriculum. The course itself, its lessons and any
        other programs that use it are not changed.
      </p>
      {error ? <Notice tone="error">{error}</Notice> : null}
      <div className="modal-actions">
        <button className="outline-button" type="button" disabled={pending} onClick={onClose}>
          Cancel
        </button>
        <button className="button danger-button" type="button" disabled={pending} onClick={remove}>
          {pending ? 'Removing…' : 'Remove from Program'}
        </button>
      </div>
    </Modal>
  )
}
