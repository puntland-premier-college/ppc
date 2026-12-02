'use client'

import { FileClock } from 'lucide-react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { useState, useTransition } from 'react'

import { Notice } from '@/components/shared/notice'
import {
  deleteInstructorRegistrationDraft,
  deleteStaleInstructorRegistrationDrafts,
} from '@/lib/admin/instructor-registration/actions'
import { INSTRUCTOR_STEPS, INSTRUCTOR_STEP_LABELS } from '@/lib/admin/instructor-registration/types'
import {
  deleteStaleStudentRegistrationDrafts,
  deleteStudentRegistrationDraft,
} from '@/lib/admin/student-registration/actions'
import { STALE_DRAFT_DAYS } from '@/lib/admin/student-registration/draft-types'
import { ADMISSION_STEPS, ADMISSION_STEP_LABELS } from '@/lib/admin/student-registration/types'
import { formatInstantInEat } from '@/lib/timezone/somalia'

type NoticeState = { text: string; tone: 'success' | 'error' } | null

export type DraftKind = 'student' | 'instructor'

/** Fields every draft summary has, for both students and instructors. */
export type DraftView = {
  id: string
  name: string | null
  email: string | null
  resumeStep: string
  completedSteps: number
  documentCount: number
  updatedAt: string
  isStale: boolean
}

const KINDS = {
  student: {
    steps: ADMISSION_STEPS as readonly string[],
    labels: ADMISSION_STEP_LABELS as Record<string, string>,
    newPath: '/admin/students/new',
    draftsPath: '/admin/students/drafts',
    deleteOne: deleteStudentRegistrationDraft,
    deleteStale: deleteStaleStudentRegistrationDrafts,
  },
  instructor: {
    steps: INSTRUCTOR_STEPS as readonly string[],
    labels: INSTRUCTOR_STEP_LABELS as Record<string, string>,
    newPath: '/admin/instructors/new',
    draftsPath: '/admin/instructors/drafts',
    deleteOne: deleteInstructorRegistrationDraft,
    deleteStale: deleteStaleInstructorRegistrationDrafts,
  },
} as const

/** Draft rows with Continue / Delete. Used by the panels and the drafts pages. */
export function DraftRows({ drafts, kind = 'student' }: { drafts: DraftView[]; kind?: DraftKind }) {
  const config = KINDS[kind]
  const router = useRouter()
  const [pending, startTransition] = useTransition()
  const [deletingId, setDeletingId] = useState<string | null>(null)
  const [notice, setNotice] = useState<NoticeState>(null)

  function onDelete(draft: DraftView) {
    const label = draft.name ?? 'this unnamed draft'
    const docs =
      draft.documentCount > 0
        ? ` and its ${draft.documentCount} uploaded document${draft.documentCount === 1 ? '' : 's'}`
        : ''
    if (!window.confirm(`Delete the registration draft for ${label}${docs}? This cannot be undone.`)) {
      return
    }
    setDeletingId(draft.id)
    startTransition(async () => {
      const result = await config.deleteOne(draft.id)
      setDeletingId(null)
      setNotice({
        text: result.message,
        tone: result.ok && !result.orphanStoragePaths.length ? 'success' : 'error',
      })
      if (result.ok) router.refresh()
    })
  }

  return (
    <>
      {notice ? <Notice tone={notice.tone}>{notice.text}</Notice> : null}
      <ul className="registration-drafts-list">
        {drafts.map((draft) => {
          const stepNumber = config.steps.indexOf(draft.resumeStep) + 1
          const href = `${config.newPath}?draft=${encodeURIComponent(draft.id)}&step=${draft.resumeStep}`
          return (
            <li key={draft.id} className={draft.isStale ? 'is-stale' : undefined}>
              <div className="registration-draft-who">
                <strong>
                  {draft.name ?? 'Unnamed draft'}
                  {draft.isStale ? (
                    <em className="registration-draft-stale" title={`Not updated for ${STALE_DRAFT_DAYS}+ days`}>
                      Stale
                    </em>
                  ) : null}
                </strong>
                <span>{draft.email ?? 'No email yet'}</span>
              </div>
              <div className="registration-draft-progress">
                <span>
                  Next: Step {stepNumber} of {config.steps.length} · {config.labels[draft.resumeStep]}
                </span>
                <span className="registration-draft-bar" aria-hidden="true">
                  <i style={{ width: `${(draft.completedSteps / (config.steps.length - 1)) * 100}%` }} />
                </span>
              </div>
              <div className="registration-draft-meta">
                <span>Updated {formatInstantInEat(draft.updatedAt)}</span>
                <span>
                  {draft.documentCount} document{draft.documentCount === 1 ? '' : 's'}
                </span>
              </div>
              <div className="registration-draft-actions">
                <Link className="button" href={href}>
                  Continue
                </Link>
                <button
                  type="button"
                  className="outline-button"
                  onClick={() => onDelete(draft)}
                  disabled={pending}
                >
                  {deletingId === draft.id ? 'Deleting…' : 'Delete'}
                </button>
              </div>
            </li>
          )
        })}
      </ul>
    </>
  )
}

/** One click to delete every stale draft, after a confirmation. */
export function DeleteStaleDraftsButton({ count, kind = 'student' }: { count: number; kind?: DraftKind }) {
  const config = KINDS[kind]
  const router = useRouter()
  const [pending, startTransition] = useTransition()
  const [notice, setNotice] = useState<NoticeState>(null)

  if (count === 0 && !notice) return null

  function onClick() {
    if (
      !window.confirm(
        `Delete ${count} stale draft${count === 1 ? '' : 's'} (not updated for ${STALE_DRAFT_DAYS}+ days) and their uploaded documents? This cannot be undone.`,
      )
    ) {
      return
    }
    startTransition(async () => {
      const result = await config.deleteStale()
      setNotice({
        text: result.message,
        tone: result.ok && result.failed === 0 && !result.orphanStoragePaths.length ? 'success' : 'error',
      })
      if (result.ok) router.refresh()
    })
  }

  return (
    <div className="registration-drafts-stale-action">
      {count > 0 ? (
        <button type="button" className="outline-button danger-outline" onClick={onClick} disabled={pending}>
          {pending ? 'Deleting…' : `Delete ${count} stale draft${count === 1 ? '' : 's'}`}
        </button>
      ) : null}
      {notice ? <Notice tone={notice.tone}>{notice.text}</Notice> : null}
    </div>
  )
}

/** Compact panel on a list page: the latest few drafts plus a link to all of them. */
export function RegistrationDrafts({
  drafts,
  allCount,
  staleCount,
  loadError,
  kind = 'student',
}: {
  drafts: DraftView[]
  allCount: number
  staleCount: number
  loadError?: string | null
  kind?: DraftKind
}) {
  const config = KINDS[kind]
  if (!loadError && allCount === 0) return null
  const hidden = allCount - drafts.length

  return (
    <section className="registration-drafts" aria-labelledby={`registration-drafts-title-${kind}`}>
      <div className="registration-drafts-heading">
        <FileClock aria-hidden="true" />
        <div>
          <h2 id={`registration-drafts-title-${kind}`}>
            Unfinished registrations{allCount ? ` (${allCount})` : ''}
          </h2>
          <p>
            Saved drafts that have not been registered yet.
            {staleCount > 0
              ? ` ${staleCount} ${staleCount === 1 ? 'has' : 'have'} not been updated for ${STALE_DRAFT_DAYS}+ days.`
              : ' Continue where you left off.'}
          </p>
        </div>
        {allCount > 0 ? (
          <Link className="text-link registration-drafts-all" href={config.draftsPath}>
            View all drafts ({allCount}) →
          </Link>
        ) : null}
      </div>
      {loadError ? <Notice tone="error">{loadError}</Notice> : null}
      {drafts.length ? <DraftRows drafts={drafts} kind={kind} /> : null}
      {hidden > 0 ? (
        <p className="registration-drafts-more">
          <Link className="text-link" href={config.draftsPath}>
            + {hidden} more draft{hidden === 1 ? '' : 's'}
          </Link>
        </p>
      ) : null}
    </section>
  )
}
