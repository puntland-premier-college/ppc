'use client'

import { CheckCircle2, ExternalLink, FileText, Trash2, Upload } from 'lucide-react'
import { useRouter } from 'next/navigation'
import { useEffect, useRef, useState, useTransition } from 'react'

import { Notice } from '@/components/shared/notice'
import { PageHeader } from '@/components/shared/page-header'
import {
  confirmStudentDocument,
  prepareStudentDocumentUpload,
  removeStudentDocument,
} from '@/lib/student/documents-actions'
import {
  STUDENT_DOCUMENT_LABELS,
  STUDENT_DOCUMENT_MIME,
  STUDENT_DOCUMENT_TYPES,
  validateStudentDocument,
  type StudentDocumentType,
} from '@/lib/student/documents-shared'

type MyDocument = {
  id: string
  type: StudentDocumentType
  fileName: string
  mimeType: string
  byteSize: number
  uploadedAt: string
  url: string | null
  source: 'registration' | 'portal'
}

function size(bytes: number): string {
  if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024))} KB`
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`
}

function date(iso: string): string {
  const d = new Date(iso)
  return Number.isNaN(d.getTime()) ? '' : d.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' })
}

type Progress = { name: string; loaded: number; total: number }

function DocumentRow({ type, docs, onDone }: { type: StudentDocumentType; docs: MyDocument[]; onDone: (msg: string, tone: 'success' | 'error') => void }) {
  const router = useRouter()
  const input = useRef<HTMLInputElement>(null)
  const xhr = useRef<XMLHttpRequest | null>(null)
  const [progress, setProgress] = useState<Progress | null>(null)
  const [error, setError] = useState('')
  const [pending, startTransition] = useTransition()

  useEffect(() => () => xhr.current?.abort(), [])

  async function upload(file: File) {
    setError('')
    const meta = { type, fileName: file.name, size: file.size, mime: file.type }
    const problem = validateStudentDocument(meta)
    if (problem) {
      setError(problem)
      return
    }
    setProgress({ name: file.name, loaded: 0, total: file.size })
    const ticket = await prepareStudentDocumentUpload(meta)
    if (!ticket.ok) {
      setProgress(null)
      setError(ticket.message)
      return
    }
    const body = new FormData()
    body.append('cacheControl', '3600')
    body.append('', file)
    const request = new XMLHttpRequest()
    xhr.current = request
    request.open('PUT', ticket.signedUrl)
    request.setRequestHeader('x-upsert', 'false')
    request.upload.onprogress = (e) => {
      if (e.lengthComputable) setProgress({ name: file.name, loaded: Math.min(e.loaded, file.size), total: file.size })
    }
    request.onerror = () => {
      xhr.current = null
      setProgress(null)
      setError('The upload stopped. Check your connection and try again.')
    }
    request.onabort = () => {
      xhr.current = null
      setProgress(null)
    }
    request.onload = async () => {
      xhr.current = null
      if (request.status < 200 || request.status >= 300) {
        setProgress(null)
        setError('The upload failed. Please try again.')
        return
      }
      const saved = await confirmStudentDocument({ ...meta, path: ticket.path })
      setProgress(null)
      if (!saved.ok) {
        setError(saved.message)
        return
      }
      onDone(saved.message, 'success')
      router.refresh()
    }
    request.send(body)
  }

  function remove(doc: MyDocument) {
    startTransition(async () => {
      const result = await removeStudentDocument(doc.id)
      onDone(result.message, result.ok ? 'success' : 'error')
      if (result.ok) router.refresh()
    })
  }

  const percent = progress ? Math.floor((progress.loaded / Math.max(progress.total, 1)) * 100) : 0

  return (
    <li className="student-doc-row">
      <div className="student-doc-head">
        <span className={`student-doc-icon${docs.length ? ' is-done' : ''}`}>
          {docs.length ? <CheckCircle2 aria-hidden /> : <FileText aria-hidden />}
        </span>
        <div className="student-doc-title">
          <strong>{STUDENT_DOCUMENT_LABELS[type]}</strong>
          <small>{docs.length ? `${docs.length} file${docs.length === 1 ? '' : 's'}` : 'Not uploaded · optional'}</small>
        </div>
        <input
          ref={input}
          type="file"
          className="sr-only"
          accept={STUDENT_DOCUMENT_MIME.join(',')}
          onChange={(e) => {
            const file = e.target.files?.[0]
            if (file) void upload(file)
            e.target.value = ''
          }}
        />
        <button
          type="button"
          className="outline-button student-doc-upload"
          disabled={Boolean(progress) || pending}
          onClick={() => input.current?.click()}
        >
          <Upload aria-hidden /> {docs.length ? 'Upload another' : 'Upload'}
        </button>
      </div>

      {progress ? (
        <div className="student-doc-progress" aria-live="polite">
          <div className="student-doc-progress-top">
            <span>{progress.name}</span>
            <strong>{percent}%</strong>
          </div>
          <div className="cce-progress" role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={percent}>
            <span style={{ width: `${percent}%` }} />
          </div>
          <div className="student-doc-progress-top">
            <small>
              {percent < 100 ? `Uploading… ${size(progress.loaded)} of ${size(progress.total)}` : 'Finishing…'}
            </small>
            <button type="button" className="text-link" onClick={() => xhr.current?.abort()}>
              Cancel
            </button>
          </div>
        </div>
      ) : null}

      {error ? <p className="student-doc-error">{error}</p> : null}

      {docs.length ? (
        <ul className="student-doc-files">
          {docs.map((doc) => (
            <li key={`${doc.source}-${doc.id}`}>
              <span className="student-doc-file">
                {doc.fileName}
                <small>
                  {size(doc.byteSize)} · {date(doc.uploadedAt)} ·{' '}
                  {doc.source === 'registration' ? 'From registration' : 'Uploaded by you'}
                </small>
              </span>
              {doc.url ? (
                <a className="text-link" href={doc.url} target="_blank" rel="noopener noreferrer">
                  <ExternalLink aria-hidden /> View
                </a>
              ) : null}
              {doc.source === 'portal' ? (
                <button
                  type="button"
                  className="text-link student-doc-remove"
                  disabled={pending}
                  onClick={() => remove(doc)}
                  aria-label={`Remove ${doc.fileName}`}
                >
                  <Trash2 aria-hidden /> Remove
                </button>
              ) : null}
            </li>
          ))}
        </ul>
      ) : null}
    </li>
  )
}

export function StudentDocumentsView({ documents }: { documents: MyDocument[] }) {
  const [notice, setNotice] = useState<{ text: string; tone: 'success' | 'error' } | null>(null)
  return (
    <section className="dashboard-content profile-page student-documents-page">
      <PageHeader
        className="page-title-row profile-title"
        eyebrow="Student account"
        title="My Documents"
        description="Upload your documents when the college asks for them. All documents are optional; files are private to you and the college administration."
      />
      {notice ? <Notice tone={notice.tone}>{notice.text}</Notice> : null}
      <ul className="student-doc-list">
        {STUDENT_DOCUMENT_TYPES.map((type) => (
          <DocumentRow
            key={type}
            type={type}
            docs={documents.filter((d) => d.type === type)}
            onDone={(text, tone) => setNotice({ text, tone })}
          />
        ))}
      </ul>
      <p className="student-doc-hint">PDF, JPG, PNG or WEBP · up to 10 MB per file.</p>
    </section>
  )
}
