'use client'

import {
  ArrowDown,
  ArrowUp,
  BookOpen,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  CircleDashed,
  FileText,
  Layers,
  Link2,
  ListChecks,
  Pencil,
  Plus,
  Upload,
  Video,
} from 'lucide-react'
import { useRouter } from 'next/navigation'
import { useEffect, useMemo, useRef, useState, useTransition, type FormEvent, type ReactNode } from 'react'

import { Modal } from '@/components/shared/modal'
import { Notice } from '@/components/shared/notice'
import {
  createLesson,
  createMaterial,
  createModule,
  prepareMaterialUpload,
  reorderLesson,
  reorderMaterial,
  reorderModule,
  setLessonPublished,
  updateLesson,
  updateMaterial,
  updateModule,
} from '@/lib/learning/content-actions'
import { resolveExternalVideoEmbed } from '@/lib/learning/external-video'
import {
  formatFileSize,
  MATERIAL_FILE_ACCEPT,
  materialFileDisplayName,
  parseMaterialStorageRef,
  validateMaterialFile,
} from '@/lib/learning/material-files'
import type { DbMaterialType, LearningLesson, LearningMaterial, LearningModule } from '@/types'

/* ------------------------------------------------------------------ */
/* Content kinds shown to authors (plain words, one choice per item)    */
/* ------------------------------------------------------------------ */

type ContentKind = 'video' | 'text' | 'pdf' | 'external_link'

const CONTENT_KINDS: Array<{ kind: ContentKind; label: string; hint: string; icon: ReactNode }> = [
  { kind: 'video', label: 'Video', hint: 'YouTube or Vimeo link', icon: <Video aria-hidden /> },
  { kind: 'text', label: 'Reading', hint: 'Notes students read on the page', icon: <BookOpen aria-hidden /> },
  { kind: 'pdf', label: 'PDF or document', hint: 'Upload a PDF, Word or slides file', icon: <FileText aria-hidden /> },
  { kind: 'external_link', label: 'Web link', hint: 'A website or online resource', icon: <Link2 aria-hidden /> },
]

function kindOf(type: DbMaterialType): ContentKind {
  if (type === 'video' || type === 'text' || type === 'external_link') return type
  return 'pdf'
}

function kindLabel(type: DbMaterialType): string {
  return CONTENT_KINDS.find((k) => k.kind === kindOf(type))?.label ?? type
}

function KindIcon({ type }: { type: DbMaterialType }) {
  const kind = kindOf(type)
  if (kind === 'video') return <Video aria-hidden />
  if (kind === 'text') return <BookOpen aria-hidden />
  if (kind === 'external_link') return <Link2 aria-hidden />
  return <FileText aria-hidden />
}

function plural(n: number, word: string) {
  return `${n} ${word}${n === 1 ? '' : 's'}`
}

/* ------------------------------------------------------------------ */
/* Content form (type picker + only the fields that type needs)        */
/* ------------------------------------------------------------------ */

type UploadState =
  | { status: 'idle' }
  | { status: 'uploading'; name: string; size: number; loaded: number }
  | { status: 'done'; name: string; size?: number; fileRef: string }
  | { status: 'error'; message: string }

/** Upload straight to private storage with a live percentage; the saved value is a storage ref. */
function MaterialFileUpload({
  lessonId,
  initialRef,
  disabled,
  onBusyChange,
}: {
  lessonId: string
  initialRef: string | null
  disabled: boolean
  onBusyChange: (busy: boolean) => void
}) {
  const inputRef = useRef<HTMLInputElement>(null)
  const xhrRef = useRef<XMLHttpRequest | null>(null)
  const [dragging, setDragging] = useState(false)
  const [state, setState] = useState<UploadState>(() => {
    const name = materialFileDisplayName(initialRef)
    return initialRef && name ? { status: 'done', name, fileRef: initialRef } : { status: 'idle' }
  })

  useEffect(() => () => xhrRef.current?.abort(), [])

  function finish(next: UploadState) {
    xhrRef.current = null
    setState(next)
    onBusyChange(false)
  }

  async function start(file: File) {
    const problem = validateMaterialFile(file)
    if (problem) {
      setState({ status: 'error', message: problem })
      return
    }
    onBusyChange(true)
    setState({ status: 'uploading', name: file.name, size: file.size, loaded: 0 })

    const fd = new FormData()
    fd.set('lessonId', lessonId)
    fd.set('fileName', file.name)
    fd.set('fileSize', String(file.size))
    fd.set('fileType', file.type)
    let ticket: Awaited<ReturnType<typeof prepareMaterialUpload>>
    try {
      ticket = await prepareMaterialUpload(fd)
    } catch {
      finish({ status: 'error', message: 'Could not start the upload. Check your connection and try again.' })
      return
    }
    if (!ticket.ok) {
      finish({ status: 'error', message: ticket.message })
      return
    }

    const body = new FormData()
    body.append('cacheControl', '3600')
    body.append('', new File([file], file.name, { type: ticket.contentType }))

    const xhr = new XMLHttpRequest()
    xhrRef.current = xhr
    xhr.open('PUT', ticket.signedUrl)
    xhr.setRequestHeader('x-upsert', 'false')
    xhr.upload.onprogress = (event) => {
      if (event.lengthComputable) {
        setState({ status: 'uploading', name: file.name, size: file.size, loaded: Math.min(event.loaded, file.size) })
      }
    }
    xhr.onload = () => {
      if (xhr.status >= 200 && xhr.status < 300) {
        finish({ status: 'done', name: file.name, size: file.size, fileRef: ticket.fileRef })
        const title = document.getElementById('cce-material-title') as HTMLInputElement | null
        if (title && !title.value.trim()) title.value = file.name.replace(/\.[^.]+$/, '')
      } else {
        finish({
          status: 'error',
          message:
            xhr.status === 413
              ? 'The file is too large for storage. Choose a smaller file.'
              : 'The upload failed. Please try again.',
        })
      }
    }
    xhr.onerror = () => finish({ status: 'error', message: 'The upload stopped. Check your connection and try again.' })
    xhr.onabort = () => finish({ status: 'idle' })
    xhr.send(body)
  }

  function pick(files: FileList | null) {
    const file = files?.[0]
    if (file) void start(file)
    if (inputRef.current) inputRef.current.value = ''
  }

  const percent =
    state.status === 'uploading' ? (state.size ? Math.floor((state.loaded / state.size) * 100) : 0) : 0

  return (
    <div className="cce-upload">
      <input type="hidden" name="fileUrl" value={state.status === 'done' ? state.fileRef : ''} />
      <input
        ref={inputRef}
        id="cce-upload-input"
        type="file"
        accept={MATERIAL_FILE_ACCEPT}
        className="cce-upload-input"
        disabled={disabled || state.status === 'uploading'}
        onChange={(e) => pick(e.target.files)}
      />

      {state.status === 'uploading' ? (
        <div className="cce-upload-progress" aria-live="polite">
          <div className="cce-upload-file">
            <FileText aria-hidden />
            <span className="cce-upload-name">{state.name}</span>
            <strong className="cce-upload-percent">{percent}%</strong>
          </div>
          <div
            className="cce-progress"
            role="progressbar"
            aria-label={`Uploading ${state.name}`}
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={percent}
          >
            <span style={{ width: `${percent}%` }} />
          </div>
          <div className="cce-upload-meta">
            <span>
              {percent < 100
                ? `Uploading… ${formatFileSize(state.loaded)} of ${formatFileSize(state.size)}`
                : 'Finishing…'}
            </span>
            <button type="button" className="cce-link-button" onClick={() => xhrRef.current?.abort()}>
              Cancel upload
            </button>
          </div>
        </div>
      ) : state.status === 'done' ? (
        <div className="cce-upload-done">
          <CheckCircle2 aria-hidden />
          <span className="cce-upload-name">{state.name}</span>
          {state.size ? <small>{formatFileSize(state.size)}</small> : null}
          <span className="cce-upload-ok">100% · Uploaded</span>
          <button
            type="button"
            className="cce-link-button"
            disabled={disabled}
            onClick={() => inputRef.current?.click()}
          >
            Replace file
          </button>
        </div>
      ) : (
        <label
          htmlFor="cce-upload-input"
          className={`cce-dropzone${dragging ? ' is-dragging' : ''}${disabled ? ' is-disabled' : ''}`}
          onDragOver={(e) => {
            e.preventDefault()
            if (!disabled) setDragging(true)
          }}
          onDragLeave={() => setDragging(false)}
          onDrop={(e) => {
            e.preventDefault()
            setDragging(false)
            if (!disabled) pick(e.dataTransfer.files)
          }}
        >
          <Upload aria-hidden />
          <strong>Choose a file or drag it here</strong>
          <small>PDF, Word, PowerPoint, Excel or text · up to 50 MB</small>
        </label>
      )}

      {state.status === 'error' ? <p className="cce-field-error">{state.message}</p> : null}
    </div>
  )
}

function ContentFields({
  pending,
  initial,
  lessonId,
  onBusyChange,
}: {
  pending: boolean
  initial?: LearningMaterial
  lessonId: string
  onBusyChange: (busy: boolean) => void
}) {
  // Keep document/file types when editing older items; new "PDF or document" items are saved as pdf.
  const [kind, setKind] = useState<ContentKind>(initial ? kindOf(initial.materialType) : 'video')
  const initialUploadRef = parseMaterialStorageRef(initial?.fileUrl) ? (initial?.fileUrl ?? null) : null
  const [fileSource, setFileSource] = useState<'upload' | 'link'>(
    initial?.fileUrl && !initialUploadRef && kindOf(initial.materialType) === 'pdf' ? 'link' : 'upload',
  )
  const [uploadBusy, setUploadBusy] = useState(false)
  function setBusy(busy: boolean) {
    setUploadBusy(busy)
    onBusyChange(busy)
  }
  const storedType: DbMaterialType =
    kind === 'pdf' && initial && kindOf(initial.materialType) === 'pdf' ? initial.materialType : kind
  const [videoUrl, setVideoUrl] = useState(initial?.externalUrl ?? '')
  const [showDirectFile, setShowDirectFile] = useState(Boolean(initial?.fileUrl && kind === 'video'))
  const preview = useMemo(() => resolveExternalVideoEmbed(videoUrl), [videoUrl])

  return (
    <>
      <input type="hidden" name="materialType" value={storedType} />
      <fieldset className="cce-kind-picker" disabled={pending || uploadBusy}>
        <legend>What are you adding?</legend>
        {CONTENT_KINDS.map((k) => (
          <label key={k.kind} className={kind === k.kind ? 'is-selected' : undefined}>
            <input type="radio" name="contentKind" checked={kind === k.kind} onChange={() => setKind(k.kind)} />
            <span className="cce-kind-icon">{k.icon}</span>
            <strong>{k.label}</strong>
            <small>{k.hint}</small>
          </label>
        ))}
      </fieldset>

      {kind === 'video' ? (
        <div className="cce-field" key="video">
          <label htmlFor="cce-video-url">Video link</label>
          <input
            id="cce-video-url"
            name="externalUrl"
            disabled={pending}
            value={videoUrl}
            onChange={(e) => setVideoUrl(e.target.value)}
            placeholder="https://www.youtube.com/watch?v=…"
            required={!showDirectFile}
            autoComplete="off"
          />
          <p className="cce-help">Copy the address of the video from YouTube or Vimeo and paste it here.</p>
          {preview.ok ? (
            <div className="cce-video-preview">
              <iframe
                src={preview.embedUrl}
                title="Video preview"
                allow="encrypted-media; picture-in-picture; fullscreen"
                allowFullScreen
                loading="lazy"
              />
              <span>
                <CheckCircle2 aria-hidden /> Video found. This is what students will see.
              </span>
            </div>
          ) : videoUrl.trim() ? (
            <p className="cce-field-error">
              {preview.reason === 'unsupported'
                ? 'Only YouTube and Vimeo links can be played inside the lesson. For other sites, choose "Web link".'
                : 'This does not look like a video link. Open the video, copy the address bar, and paste it again.'}
            </p>
          ) : null}
          {showDirectFile ? (
            <>
              <label htmlFor="cce-video-file">Direct video file link (.mp4)</label>
              <input
                id="cce-video-file"
                name="fileUrl"
                disabled={pending}
                defaultValue={initial?.fileUrl ?? ''}
                placeholder="https://…/lecture.mp4"
              />
            </>
          ) : (
            <button type="button" className="cce-link-button" onClick={() => setShowDirectFile(true)}>
              I have a direct .mp4 file link instead
            </button>
          )}
        </div>
      ) : null}

      {kind === 'text' ? (
        <div className="cce-field" key="text">
          <label htmlFor="cce-text">Reading</label>
          <textarea
            id="cce-text"
            name="content"
            required
            disabled={pending}
            defaultValue={initial?.content ?? ''}
            placeholder="Write the notes students should read. Leave an empty line between paragraphs."
            rows={10}
          />
        </div>
      ) : null}

      {kind === 'pdf' ? (
        <div className="cce-field" key="pdf">
          <div className="cce-source-tabs" role="tablist" aria-label="How to add the file">
            <button
              type="button"
              role="tab"
              aria-selected={fileSource === 'upload'}
              className={fileSource === 'upload' ? 'is-selected' : undefined}
              disabled={pending || uploadBusy}
              onClick={() => setFileSource('upload')}
            >
              <Upload aria-hidden /> Upload a file
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={fileSource === 'link'}
              className={fileSource === 'link' ? 'is-selected' : undefined}
              disabled={pending || uploadBusy}
              onClick={() => setFileSource('link')}
            >
              <Link2 aria-hidden /> Paste a link
            </button>
          </div>
          {fileSource === 'upload' ? (
            <MaterialFileUpload
              lessonId={lessonId}
              initialRef={initialUploadRef}
              disabled={pending}
              onBusyChange={setBusy}
            />
          ) : (
            <>
              <label htmlFor="cce-file">File link</label>
              <input
                id="cce-file"
                name="fileUrl"
                type="url"
                required
                disabled={pending}
                defaultValue={initialUploadRef ? '' : (initial?.fileUrl ?? '')}
                placeholder="https://drive.google.com/… or https://…/notes.pdf"
              />
              <p className="cce-help">
                Paste a link that students can open, for example a Google Drive file shared as “Anyone with the link”.
              </p>
            </>
          )}
        </div>
      ) : null}

      {kind === 'external_link' ? (
        <div className="cce-field" key="link">
          <label htmlFor="cce-link">Web address</label>
          <input
            id="cce-link"
            name="externalUrl"
            type="url"
            required
            disabled={pending}
            defaultValue={initial?.externalUrl ?? ''}
            placeholder="https://…"
          />
        </div>
      ) : null}
    </>
  )
}

/* ------------------------------------------------------------------ */
/* Editor                                                             */
/* ------------------------------------------------------------------ */

type ModalState =
  | { kind: 'module'; module?: LearningModule }
  | { kind: 'lesson'; moduleId: string; lesson?: LearningLesson }
  | { kind: 'material'; lessonId: string; lessonTitle: string; material?: LearningMaterial; fresh?: boolean }
  | null

type ActionResult = { ok: boolean; message: string; id?: string }

export function CourseContentEditor({
  courseId,
  courseCode,
  modules: initialModules,
  loadError,
  variant = 'admin',
}: {
  courseId: string
  courseCode: string
  modules: LearningModule[]
  loadError?: string | null
  variant?: 'admin' | 'instructor'
}) {
  const router = useRouter()
  const [pending, startTransition] = useTransition()
  const modules = initialModules
  const [collapsed, setCollapsed] = useState<string[]>([])
  const [modal, setModal] = useState<ModalState>(null)
  const [notice, setNotice] = useState<{ text: string; tone: 'success' | 'error' } | null>(null)
  const [formError, setFormError] = useState('')
  const [uploadBusy, setUploadBusy] = useState(false)

  const lessons = modules.flatMap((m) => m.lessons)
  const published = lessons.filter((l) => l.isPublished).length
  const empty = lessons.filter((l) => l.materials.length === 0).length
  const [guideOpen, setGuideOpen] = useState(modules.length === 0)

  function open(next: ModalState) {
    setUploadBusy(false)
    setFormError('')
    setModal(next)
  }

  function run(
    action: (fd: FormData) => Promise<ActionResult>,
    fd: FormData,
    after?: (result: ActionResult) => void,
  ) {
    setFormError('')
    setNotice(null)
    startTransition(async () => {
      const result = await action(fd)
      if (!result.ok) {
        if (modal) setFormError(result.message)
        else setNotice({ tone: 'error', text: result.message })
        return
      }
      if (after) after(result)
      else {
        setModal(null)
        setNotice({ tone: 'success', text: result.message })
      }
      router.refresh()
    })
  }

  function submitModule(event: FormEvent<HTMLFormElement>, existing?: LearningModule) {
    event.preventDefault()
    const fd = new FormData(event.currentTarget)
    fd.set('courseId', courseId)
    if (existing) fd.set('moduleId', existing.id)
    run(existing ? updateModule : createModule, fd)
  }

  function submitLesson(event: FormEvent<HTMLFormElement>, moduleId: string, existing?: LearningLesson) {
    event.preventDefault()
    const fd = new FormData(event.currentTarget)
    fd.set('moduleId', moduleId)
    if (existing) {
      fd.set('lessonId', existing.id)
      run(updateLesson, fd)
      return
    }
    const title = String(fd.get('title') ?? '')
    // New lesson: go straight to adding its first piece of content.
    run(createLesson, fd, (result) => {
      if (result.id) {
        setFormError('')
        setModal({ kind: 'material', lessonId: result.id, lessonTitle: title, fresh: true })
        setNotice({ tone: 'success', text: `Lesson “${title}” created as a draft. Now add its content.` })
      } else {
        setModal(null)
        setNotice({ tone: 'success', text: result.message })
      }
    })
  }

  function submitMaterial(event: FormEvent<HTMLFormElement>, lessonId: string, existing?: LearningMaterial) {
    event.preventDefault()
    const form = event.currentTarget
    const fd = new FormData(form)
    fd.delete('contentKind')
    fd.set('lessonId', lessonId)
    if (existing) fd.set('materialId', existing.id)
    const required = form.querySelector<HTMLInputElement>('input[name="isRequired"]')
    fd.set('isRequired', required?.checked ? 'true' : 'false')
    run(existing ? updateMaterial : createMaterial, fd, () => {
      setModal(null)
      setNotice({
        tone: 'success',
        text: existing
          ? 'Content updated.'
          : 'Content added. When the lesson is ready, click Publish so students can see it.',
      })
    })
  }

  function move(action: (fd: FormData) => Promise<ActionResult>, key: string, id: string, direction: 'up' | 'down') {
    const fd = new FormData()
    fd.set(key, id)
    fd.set('direction', direction)
    run(action, fd, () => undefined)
  }

  function togglePublish(lesson: LearningLesson) {
    const fd = new FormData()
    fd.set('lessonId', lesson.id)
    fd.set('isPublished', lesson.isPublished ? 'false' : 'true')
    run(setLessonPublished, fd, (result) => setNotice({ tone: 'success', text: result.message }))
  }

  const isCollapsed = (id: string) => collapsed.includes(id)
  const toggle = (id: string) =>
    setCollapsed((c) => (c.includes(id) ? c.filter((x) => x !== id) : [...c, id]))

  return (
    <section className={`cce ${variant === 'admin' ? 'cce-admin' : 'cce-instructor'}`} aria-labelledby="cce-title">
      <header className="cce-head">
        <div>
          <p className="eyebrow orange-text">{courseCode}</p>
          <h2 id="cce-title">Course content</h2>
          <ul className="cce-summary">
            <li>
              <Layers aria-hidden /> {plural(modules.length, 'module')}
            </li>
            <li>
              <ListChecks aria-hidden /> {plural(lessons.length, 'lesson')}
            </li>
            <li className="is-good">
              <CheckCircle2 aria-hidden /> {published} published
            </li>
            <li>
              <CircleDashed aria-hidden /> {lessons.length - published} draft
            </li>
          </ul>
        </div>
        <div className="cce-head-actions">
          <button type="button" className="cce-link-button" onClick={() => setGuideOpen((v) => !v)}>
            {guideOpen ? 'Hide guide' : 'How it works'}
          </button>
          <button
            className="button cce-icon-button"
            type="button"
            disabled={pending || Boolean(loadError)}
            onClick={() => open({ kind: 'module' })}
          >
            <Plus aria-hidden /> Add module
          </button>
        </div>
      </header>

      {guideOpen ? (
        <ol className="cce-guide">
          <li>
            <strong>Add a module</strong>
            <span>A module is a chapter or week, e.g. “Week 1: Introduction”.</span>
          </li>
          <li>
            <strong>Add lessons to the module</strong>
            <span>Each lesson is one topic students study.</span>
          </li>
          <li>
            <strong>Add content to each lesson</strong>
            <span>A video, reading, PDF or web link. A lesson can have more than one.</span>
          </li>
          <li>
            <strong>Publish the lesson</strong>
            <span>Students only see published lessons. Drafts stay hidden until you are ready.</span>
          </li>
        </ol>
      ) : null}

      {notice ? <Notice tone={notice.tone}>{notice.text}</Notice> : null}
      {loadError ? <Notice tone="error">{loadError}</Notice> : null}
      {!loadError && empty > 0 ? (
        <p className="cce-warning">
          {plural(empty, 'lesson')} {empty === 1 ? 'has' : 'have'} no content yet. Add content before publishing.
        </p>
      ) : null}

      {!loadError && modules.length === 0 ? (
        <div className="cce-empty">
          <Layers aria-hidden />
          <h3>Start by adding the first module</h3>
          <p>Modules organise the course into chapters or weeks. You will add lessons inside each module.</p>
          <button className="button" type="button" disabled={pending} onClick={() => open({ kind: 'module' })}>
            Add the first module
          </button>
        </div>
      ) : null}

      {!loadError ? (
        <div className="cce-modules">
          {modules.map((module, mi) => {
            const moduleNumber = mi + 1
            const pub = module.lessons.filter((l) => l.isPublished).length
            const closed = isCollapsed(module.id)
            return (
              <article className="cce-module" key={module.id}>
                <div className="cce-module-head">
                  <button
                    type="button"
                    className="cce-module-toggle"
                    aria-expanded={!closed}
                    onClick={() => toggle(module.id)}
                  >
                    {closed ? <ChevronRight aria-hidden /> : <ChevronDown aria-hidden />}
                    <span className="cce-module-number">Module {moduleNumber}</span>
                    <span className="cce-module-title">{module.title}</span>
                  </button>
                  <span className="cce-module-meta">
                    {plural(module.lessons.length, 'lesson')} · {pub} published
                  </span>
                  <div className="cce-row-actions">
                    <IconButton
                      label={`Move ${module.title} up`}
                      disabled={pending || mi === 0}
                      onClick={() => move(reorderModule, 'moduleId', module.id, 'up')}
                    >
                      <ArrowUp />
                    </IconButton>
                    <IconButton
                      label={`Move ${module.title} down`}
                      disabled={pending || mi === modules.length - 1}
                      onClick={() => move(reorderModule, 'moduleId', module.id, 'down')}
                    >
                      <ArrowDown />
                    </IconButton>
                    <IconButton label={`Edit ${module.title}`} disabled={pending} onClick={() => open({ kind: 'module', module })}>
                      <Pencil />
                    </IconButton>
                  </div>
                </div>

                {!closed ? (
                  <div className="cce-module-body">
                    {module.description ? <p className="cce-module-description">{module.description}</p> : null}

                    {module.lessons.length === 0 ? (
                      <p className="cce-muted">No lessons in this module yet.</p>
                    ) : (
                      <ol className="cce-lessons">
                        {module.lessons.map((lesson, li) => {
                          const hasContent = lesson.materials.length > 0
                          return (
                            <li key={lesson.id} className={`cce-lesson ${lesson.isPublished ? 'is-published' : 'is-draft'}`}>
                              <div className="cce-lesson-head">
                                <span className="cce-lesson-number">
                                  {moduleNumber}.{li + 1}
                                </span>
                                <div className="cce-lesson-copy">
                                  <strong>{lesson.title}</strong>
                                  {lesson.description ? <small>{lesson.description}</small> : null}
                                </div>
                                <span className={`cce-status ${lesson.isPublished ? 'is-published' : 'is-draft'}`}>
                                  {lesson.isPublished ? (
                                    <>
                                      <CheckCircle2 aria-hidden /> Published
                                    </>
                                  ) : (
                                    <>
                                      <CircleDashed aria-hidden /> Draft
                                    </>
                                  )}
                                </span>
                                <div className="cce-row-actions">
                                  <IconButton
                                    label={`Move ${lesson.title} up`}
                                    disabled={pending || li === 0}
                                    onClick={() => move(reorderLesson, 'lessonId', lesson.id, 'up')}
                                  >
                                    <ArrowUp />
                                  </IconButton>
                                  <IconButton
                                    label={`Move ${lesson.title} down`}
                                    disabled={pending || li === module.lessons.length - 1}
                                    onClick={() => move(reorderLesson, 'lessonId', lesson.id, 'down')}
                                  >
                                    <ArrowDown />
                                  </IconButton>
                                  <IconButton
                                    label={`Edit ${lesson.title}`}
                                    disabled={pending}
                                    onClick={() => open({ kind: 'lesson', moduleId: module.id, lesson })}
                                  >
                                    <Pencil />
                                  </IconButton>
                                </div>
                              </div>

                              <div className="cce-materials">
                                {hasContent ? (
                                  <ul>
                                    {lesson.materials.map((material, ci) => (
                                      <li key={material.id} className="cce-material">
                                        <span className={`cce-material-icon kind-${kindOf(material.materialType)}`}>
                                          <KindIcon type={material.materialType} />
                                        </span>
                                        <span className="cce-material-copy">
                                          <strong>{material.title}</strong>
                                          <small>
                                            {kindLabel(material.materialType)}
                                            {material.isRequired ? ' · Required' : ''}
                                          </small>
                                        </span>
                                        <div className="cce-row-actions">
                                          <IconButton
                                            label={`Move ${material.title} up`}
                                            disabled={pending || ci === 0}
                                            onClick={() => move(reorderMaterial, 'materialId', material.id, 'up')}
                                          >
                                            <ArrowUp />
                                          </IconButton>
                                          <IconButton
                                            label={`Move ${material.title} down`}
                                            disabled={pending || ci === lesson.materials.length - 1}
                                            onClick={() => move(reorderMaterial, 'materialId', material.id, 'down')}
                                          >
                                            <ArrowDown />
                                          </IconButton>
                                          <IconButton
                                            label={`Edit ${material.title}`}
                                            disabled={pending}
                                            onClick={() =>
                                              open({ kind: 'material', lessonId: lesson.id, lessonTitle: lesson.title, material })
                                            }
                                          >
                                            <Pencil />
                                          </IconButton>
                                        </div>
                                      </li>
                                    ))}
                                  </ul>
                                ) : (
                                  <p className="cce-no-content">No content yet. Add a video, reading, PDF or link.</p>
                                )}
                                <div className="cce-lesson-actions">
                                  <button
                                    type="button"
                                    className="outline-button cce-icon-button"
                                    disabled={pending}
                                    onClick={() => open({ kind: 'material', lessonId: lesson.id, lessonTitle: lesson.title })}
                                  >
                                    <Plus aria-hidden /> Add content
                                  </button>
                                  <button
                                    type="button"
                                    className={lesson.isPublished ? 'outline-button' : 'button'}
                                    disabled={pending || (!lesson.isPublished && !hasContent)}
                                    title={!lesson.isPublished && !hasContent ? 'Add content first' : undefined}
                                    onClick={() => togglePublish(lesson)}
                                  >
                                    {lesson.isPublished ? 'Unpublish' : 'Publish'}
                                  </button>
                                </div>
                              </div>
                            </li>
                          )
                        })}
                      </ol>
                    )}

                    <button
                      className="cce-add-lesson"
                      type="button"
                      disabled={pending}
                      onClick={() => open({ kind: 'lesson', moduleId: module.id })}
                    >
                      <Plus aria-hidden /> Add a lesson to {module.title}
                    </button>
                  </div>
                ) : null}
              </article>
            )
          })}
        </div>
      ) : null}

      {modal ? (
        <Modal
          onClose={pending ? () => undefined : () => setModal(null)}
          showClose={!pending}
          closeOnBackdrop={false}
          labelledBy="cce-modal-title"
          className="cce-modal"
        >
          {modal.kind === 'module' ? (
            <>
              <div className="eyebrow orange-text">{modal.module ? 'Edit module' : 'Step 1 · Module'}</div>
              <h2 id="cce-modal-title">{modal.module ? 'Edit module' : 'Add a module'}</h2>
              <p className="modal-muted">A module groups related lessons, such as a chapter or a week of the course.</p>
              {formError ? <Notice tone="error">{formError}</Notice> : null}
              <form onSubmit={(e) => submitModule(e, modal.module)} className="cce-form">
                <div className="cce-field">
                  <label htmlFor="cce-module-title">Module name</label>
                  <input
                    id="cce-module-title"
                    name="title"
                    required
                    minLength={2}
                    autoFocus
                    disabled={pending}
                    defaultValue={modal.module?.title ?? ''}
                    placeholder="e.g. Week 1: Introduction to computers"
                  />
                </div>
                <div className="cce-field">
                  <label htmlFor="cce-module-desc">
                    Short description <span className="cce-optional">optional</span>
                  </label>
                  <textarea
                    id="cce-module-desc"
                    name="description"
                    rows={3}
                    disabled={pending}
                    defaultValue={modal.module?.description ?? ''}
                    placeholder="What students will learn in this module"
                  />
                </div>
                <FormActions pending={pending} onCancel={() => setModal(null)} label={modal.module ? 'Save changes' : 'Add module'} />
              </form>
            </>
          ) : null}

          {modal.kind === 'lesson' ? (
            <>
              <div className="eyebrow orange-text">{modal.lesson ? 'Edit lesson' : 'Step 2 · Lesson'}</div>
              <h2 id="cce-modal-title">{modal.lesson ? 'Edit lesson' : 'Add a lesson'}</h2>
              <p className="modal-muted">
                {modal.lesson
                  ? 'Change the lesson name or description. Content and publishing are managed on the course page.'
                  : 'Give the lesson a name. Next you will add its video, reading or files. It stays a draft until you publish it.'}
              </p>
              {formError ? <Notice tone="error">{formError}</Notice> : null}
              <form onSubmit={(e) => submitLesson(e, modal.moduleId, modal.lesson)} className="cce-form">
                <div className="cce-field">
                  <label htmlFor="cce-lesson-title">Lesson name</label>
                  <input
                    id="cce-lesson-title"
                    name="title"
                    required
                    minLength={2}
                    autoFocus
                    disabled={pending}
                    defaultValue={modal.lesson?.title ?? ''}
                    placeholder="e.g. Inside the computer: hardware"
                  />
                </div>
                <div className="cce-field">
                  <label htmlFor="cce-lesson-desc">
                    Short description <span className="cce-optional">optional</span>
                  </label>
                  <textarea
                    id="cce-lesson-desc"
                    name="description"
                    rows={3}
                    disabled={pending}
                    defaultValue={modal.lesson?.description ?? ''}
                    placeholder="One or two sentences students see before they open the lesson"
                  />
                </div>
                <FormActions
                  pending={pending}
                  onCancel={() => setModal(null)}
                  label={modal.lesson ? 'Save changes' : 'Create lesson and add content'}
                />
              </form>
            </>
          ) : null}

          {modal.kind === 'material' ? (
            <>
              <div className="eyebrow orange-text">{modal.material ? 'Edit content' : 'Step 3 · Content'}</div>
              <h2 id="cce-modal-title">{modal.material ? 'Edit content' : 'Add content'}</h2>
              <p className="modal-muted">
                Lesson: <strong>{modal.lessonTitle}</strong>
                {modal.fresh ? '. Add the first piece of content for this lesson.' : ''}
              </p>
              {formError ? <Notice tone="error">{formError}</Notice> : null}
              <form
                onSubmit={(e) => submitMaterial(e, modal.lessonId, modal.material)}
                className="cce-form"
                key={modal.material?.id ?? `new-${modal.lessonId}`}
              >
                <ContentFields
                  pending={pending}
                  initial={modal.material}
                  lessonId={modal.lessonId}
                  onBusyChange={setUploadBusy}
                />
                <div className="cce-field">
                  <label htmlFor="cce-material-title">Title shown to students</label>
                  <input
                    id="cce-material-title"
                    name="title"
                    required
                    minLength={2}
                    disabled={pending}
                    defaultValue={modal.material?.title ?? ''}
                    placeholder="e.g. Lecture video, Chapter 1 notes"
                  />
                </div>
                <label className="cce-check">
                  <input
                    name="isRequired"
                    type="checkbox"
                    disabled={pending}
                    defaultChecked={modal.material?.isRequired ?? true}
                  />
                  <span>
                    <strong>Required</strong>
                    <small>Students should go through this to finish the lesson.</small>
                  </span>
                </label>
                <FormActions
                  pending={pending}
                  onCancel={() => setModal(null)}
                  label={modal.material ? 'Save changes' : 'Add content'}
                  cancelLabel={modal.fresh ? 'Add content later' : 'Cancel'}
                  uploading={uploadBusy}
                />
              </form>
            </>
          ) : null}
        </Modal>
      ) : null}
    </section>
  )
}

function IconButton({
  label,
  disabled,
  onClick,
  children,
}: {
  label: string
  disabled?: boolean
  onClick: () => void
  children: ReactNode
}) {
  return (
    <button type="button" className="cce-icon" aria-label={label} title={label} disabled={disabled} onClick={onClick}>
      {children}
    </button>
  )
}

function FormActions({
  pending,
  onCancel,
  label,
  cancelLabel = 'Cancel',
  uploading = false,
}: {
  pending: boolean
  onCancel: () => void
  label: string
  cancelLabel?: string
  uploading?: boolean
}) {
  return (
    <div className="modal-actions">
      <button className="outline-button" type="button" disabled={pending} onClick={onCancel}>
        {cancelLabel}
      </button>
      <button
        className="button"
        type="submit"
        disabled={pending || uploading}
        aria-busy={pending}
        title={uploading ? 'Wait for the file to finish uploading' : undefined}
      >
        {pending ? 'Saving…' : label}
      </button>
    </div>
  )
}
