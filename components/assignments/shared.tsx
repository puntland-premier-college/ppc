'use client'

import { Download, FileText, Trash2 } from 'lucide-react'
import { useState, useTransition } from 'react'

import { createSignedDownloadAction } from '@/lib/assignments/actions'
import type { SubmissionFileView } from '@/types/assignment-live'

export type FileKind = 'attachment' | 'submission_file' | 'feedback_file'

export function formatBytes(size: number): string {
  if (!Number.isFinite(size) || size <= 0) return ''
  if (size < 1024) return `${size} B`
  if (size < 1024 * 1024) return `${Math.round(size / 102.4) / 10} KB`
  return `${Math.round(size / (1024 * 102.4)) / 10} MB`
}

/** "Due in 3 days", "Due today", "2 days late" — relative to now. */
export function dueHint(dueIso: string | null): { text: string; tone: 'muted' | 'warn' | 'bad' } | null {
  if (!dueIso) return null
  const diff = new Date(dueIso).getTime() - Date.now()
  const hours = Math.round(diff / 36e5)
  const days = Math.round(diff / 864e5)
  if (diff < 0) {
    const late = Math.abs(days)
    return { text: late === 0 ? 'Due date passed today' : `${late} day${late === 1 ? '' : 's'} past due`, tone: 'bad' }
  }
  if (hours < 24) return { text: hours <= 1 ? 'Due within the hour' : `Due in ${hours} hours`, tone: 'warn' }
  if (days <= 3) return { text: `Due in ${days} day${days === 1 ? '' : 's'}`, tone: 'warn' }
  return { text: `Due in ${days} days`, tone: 'muted' }
}

const PILL: Record<string, { label: string; tone: string }> = {
  not_submitted: { label: 'Not submitted', tone: 'grey' },
  missing: { label: 'Not submitted', tone: 'grey' },
  draft: { label: 'Draft', tone: 'grey' },
  submitted: { label: 'Submitted', tone: 'blue' },
  late: { label: 'Submitted late', tone: 'amber' },
  graded: { label: 'Marked', tone: 'green' },
  returned: { label: 'Needs changes', tone: 'orange' },
  overdue: { label: 'Missed', tone: 'red' },
  published: { label: 'Published', tone: 'green' },
  closed: { label: 'Closed', tone: 'grey' },
  archived: { label: 'Archived', tone: 'grey' },
}

export function StatusPill({ status, label }: { status: string; label?: string }) {
  const p = PILL[status] ?? { label: status, tone: 'grey' }
  return <span className={`asg-pill tone-${p.tone}`}>{label ?? p.label}</span>
}

export function useFileDownload() {
  const [pending, startTransition] = useTransition()
  const [error, setError] = useState<string | null>(null)
  const download = (kind: FileKind, id: string) => {
    const formData = new FormData()
    formData.set('kind', kind)
    formData.set('id', id)
    startTransition(async () => {
      setError(null)
      const result = await createSignedDownloadAction(formData)
      if (!result.ok) {
        setError(result.message)
        return
      }
      if ('signedUrl' in result) window.open(result.signedUrl, '_blank', 'noopener,noreferrer')
    })
  }
  return { download, pending, error }
}

export function FileList({
  files,
  kind,
  onRemove,
  removing,
}: {
  files: SubmissionFileView[]
  kind: FileKind
  onRemove?: (id: string) => void
  removing?: boolean
}) {
  const { download, pending, error } = useFileDownload()
  if (files.length === 0) return null
  return (
    <div className="asg-files">
      {files.map((file) => (
        <div className="asg-file" key={file.id}>
          <span className="asg-file-icon" aria-hidden>
            <FileText size={18} />
          </span>
          <span className="asg-file-name">
            <strong title={file.fileName}>{file.fileName}</strong>
            <small>{formatBytes(file.fileSize)}</small>
          </span>
          <button
            type="button"
            className="asg-icon-btn"
            disabled={pending}
            onClick={() => download(kind, file.id)}
            aria-label={`Download ${file.fileName}`}
            title="Download"
          >
            <Download size={16} />
          </button>
          {onRemove ? (
            <button
              type="button"
              className="asg-icon-btn danger"
              disabled={removing}
              onClick={() => onRemove(file.id)}
              aria-label={`Remove ${file.fileName}`}
              title="Remove"
            >
              <Trash2 size={16} />
            </button>
          ) : null}
        </div>
      ))}
      {error ? <p className="asg-error">{error}</p> : null}
    </div>
  )
}

/** File picker that shows the chosen files and lets the user drop them. */
export function FilePicker({
  name,
  files,
  onChange,
  required,
  hint,
}: {
  name: string
  files: File[]
  onChange: (files: File[]) => void
  required?: boolean
  hint?: string
}) {
  const [over, setOver] = useState(false)
  const add = (list: FileList | null) => {
    if (!list) return
    const next = [...files]
    for (const f of Array.from(list)) {
      if (!next.some((x) => x.name === f.name && x.size === f.size)) next.push(f)
    }
    onChange(next)
  }
  return (
    <div>
      <label
        className={`asg-drop${over ? ' over' : ''}`}
        onDragOver={(e) => {
          e.preventDefault()
          setOver(true)
        }}
        onDragLeave={() => setOver(false)}
        onDrop={(e) => {
          e.preventDefault()
          setOver(false)
          add(e.dataTransfer.files)
        }}
      >
        <input
          type="file"
          multiple
          className="sr-only"
          aria-label={name}
          required={required && files.length === 0}
          onChange={(e) => {
            add(e.target.files)
            e.target.value = ''
          }}
        />
        <strong>Choose files</strong> or drag them here
        <small>{hint ?? 'PDF, Word, PowerPoint, Excel, images, TXT or ZIP · up to 20 MB each'}</small>
      </label>
      {files.length ? (
        <ul className="asg-picked">
          {files.map((f, i) => (
            <li key={`${f.name}-${f.size}`}>
              <FileText size={15} aria-hidden />
              <span>{f.name}</span>
              <small>{formatBytes(f.size)}</small>
              <button
                type="button"
                className="asg-icon-btn danger"
                aria-label={`Remove ${f.name}`}
                onClick={() => onChange(files.filter((_, j) => j !== i))}
              >
                <Trash2 size={14} />
              </button>
            </li>
          ))}
        </ul>
      ) : null}
    </div>
  )
}
