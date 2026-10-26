'use client'

import { ArrowLeft, ArrowRight, BookOpen, ExternalLink, FileText, Video } from 'lucide-react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { useEffect, useRef, useState, useTransition } from 'react'

import { Notice } from '@/components/shared/notice'
import { materialTypeLabel } from '@/lib/learning/content-shared'
import {
  resolveExternalVideoEmbed,
  safeExternalHref,
} from '@/lib/learning/external-video'
import {
  markLessonComplete,
  recordLessonAccess,
} from '@/lib/student/progress-actions'
import type { LearningMaterial, StudentLessonDetail } from '@/types'

function MaterialIcon({ type }: { type: LearningMaterial['materialType'] }) {
  if (type === 'external_link') return <ExternalLink />
  if (type === 'text') return <BookOpen />
  if (type === 'video') return <Video />
  return <FileText />
}

function VideoMaterialBody({ material }: { material: LearningMaterial }) {
  const external = material.externalUrl
  const resolved = resolveExternalVideoEmbed(external)
  const safeHref = safeExternalHref(external)

  if (resolved.ok) {
    return (
      <div className="student-video-block">
        <div className="student-video-embed">
          <iframe
            title={`${material.title} video player`}
            src={resolved.embedUrl}
            allow="encrypted-media; picture-in-picture; fullscreen"
            allowFullScreen
            loading="lazy"
            referrerPolicy="strict-origin-when-cross-origin"
          />
        </div>
        {safeHref ? (
          <div className="student-material-links">
            <a className="text-link" href={safeHref} target="_blank" rel="noopener noreferrer">
              Open on {resolved.provider === 'youtube' ? 'YouTube' : 'Vimeo'}
            </a>
          </div>
        ) : null}
      </div>
    )
  }

  if (safeHref) {
    return (
      <div className="student-material-links">
        <a className="text-link" href={safeHref} target="_blank" rel="noopener noreferrer">
          Open video externally
        </a>
        <span className="panel-muted student-video-fallback-note">
          This video host cannot be embedded securely in PPC. Open it in a new tab to watch.
        </span>
      </div>
    )
  }

  const fileHref = material.fileUrl ? safeExternalHref(material.fileUrl) : null
  if (fileHref) {
    return (
      <div className="student-material-links">
        <a className="text-link" href={fileHref} target="_blank" rel="noopener noreferrer">
          Open video file
        </a>
      </div>
    )
  }

  return (
    <p className="panel-muted student-material-content">
      This video item has no playable URL yet.
    </p>
  )
}

function FileMaterialBody({
  material,
  label,
}: {
  material: LearningMaterial
  label: string
}) {
  const href = material.fileUrl ? safeExternalHref(material.fileUrl) : null
  if (!href) {
    return (
      <p className="panel-muted student-material-content">
        No valid file URL is available for this {label.toLowerCase()}.
      </p>
    )
  }
  return (
    <div className="student-material-links">
      <a className="text-link" href={href} target="_blank" rel="noopener noreferrer">
        Open {label}
      </a>
    </div>
  )
}

function ExternalLinkBody({ material }: { material: LearningMaterial }) {
  const href = material.externalUrl ? safeExternalHref(material.externalUrl) : null
  if (!href) {
    return (
      <p className="panel-muted student-material-content">
        This external link is missing or not a valid http(s) URL.
      </p>
    )
  }
  return (
    <div className="student-material-links">
      <a className="text-link" href={href} target="_blank" rel="noopener noreferrer">
        Open external link
      </a>
    </div>
  )
}

function MaterialBody({ material }: { material: LearningMaterial }) {
  switch (material.materialType) {
    case 'video':
      return <VideoMaterialBody material={material} />
    case 'text':
      return material.content ? (
        <div className="student-material-reading">{material.content}</div>
      ) : (
        <p className="panel-muted student-material-content">No reading content was provided.</p>
      )
    case 'pdf':
      return <FileMaterialBody material={material} label="PDF" />
    case 'document':
      return <FileMaterialBody material={material} label="document" />
    case 'file':
      return <FileMaterialBody material={material} label="file" />
    case 'external_link':
      return <ExternalLinkBody material={material} />
    default:
      return null
  }
}

export function StudentLessonPlayer({ detail }: { detail: StudentLessonDetail }) {
  const router = useRouter()
  const [pending, startTransition] = useTransition()
  const [notice, setNotice] = useState<{ text: string; tone: 'success' | 'error' } | null>(
    null,
  )
  const recorded = useRef(false)

  useEffect(() => {
    if (recorded.current) return
    recorded.current = true
    const formData = new FormData()
    formData.set('lessonId', detail.lesson.id)
    void recordLessonAccess(formData).then((result) => {
      if (!result.ok) {
        // Access recording failure must not block reading authorized content.
        setNotice({
          tone: 'error',
          text: result.message,
        })
      } else {
        router.refresh()
      }
    })
  }, [detail.lesson.id, router])

  function handleComplete() {
    setNotice(null)
    const formData = new FormData()
    formData.set('lessonId', detail.lesson.id)
    startTransition(async () => {
      const result = await markLessonComplete(formData)
      if (!result.ok) {
        setNotice({ tone: 'error', text: result.message })
        return
      }
      setNotice({ tone: 'success', text: result.message })
      router.refresh()
    })
  }

  const { course, module, lesson, materials, progress, previous, next } = detail
  const completed = progress?.status === 'completed'
  const ordered = [...materials].sort((a, b) => a.sortOrder - b.sortOrder)

  return (
    <section className="dashboard-content course-details-page student-lesson-player">
      <Link
        className="back-course-link"
        href={`/student/courses/${encodeURIComponent(course.courseCode)}`}
      >
        ← Back to {course.courseCode}
      </Link>

      <header className="course-details-header">
        <div>
          <div className="eyebrow orange-text">
            {course.courseCode} · Module {module.sortOrder}
          </div>
          <h1>{lesson.title}</h1>
          <p>
            {module.title}
            {' · '}
            {completed
              ? 'Completed'
              : progress?.status === 'in_progress'
                ? 'In progress'
                : 'Not started'}
            {ordered.length
              ? ` · ${ordered.length} content item${ordered.length === 1 ? '' : 's'}`
              : ''}
          </p>
        </div>
        <div className="course-header-actions">
          <button
            className="button"
            type="button"
            disabled={pending || completed}
            onClick={handleComplete}
          >
            {pending ? 'Saving…' : completed ? 'Completed' : 'Mark complete'}
          </button>
        </div>
      </header>

      {notice ? <Notice tone={notice.tone}>{notice.text}</Notice> : null}

      {lesson.description ? (
        <section className="course-content-panel" style={{ marginBottom: 16 }}>
          <div className="eyebrow">About this lesson</div>
          <p className="panel-muted" style={{ margin: '8px 0 0' }}>
            {lesson.description}
          </p>
        </section>
      ) : null}

      <section className="course-content-panel">
        <div className="course-content-heading">
          <div>
            <div className="eyebrow">Learning content</div>
            <h2>{ordered.length <= 1 ? 'Lesson content' : 'Lesson content items'}</h2>
            <p>
              {ordered.length === 0
                ? 'Published lesson content available to enrolled students.'
                : 'Content is shown in the order set by the instructor.'}
            </p>
          </div>
        </div>

        {ordered.length === 0 ? (
          <div className="lesson-empty">
            <strong>No content added yet</strong>
            <span>
              This lesson is published, but the instructor has not attached learning content yet.
            </span>
          </div>
        ) : (
          <div className="material-list student-material-list">
            {ordered.map((material) => (
              <article className="material-row student-material-card" key={material.id}>
                <span className="lesson-type-icon" aria-hidden>
                  <MaterialIcon type={material.materialType} />
                </span>
                <div className="lesson-copy">
                  <strong>
                    {material.title}
                    {material.isRequired ? ' · Required' : ''}
                  </strong>
                  {ordered.length > 1 ? (
                    <span>{materialTypeLabel(material.materialType)}</span>
                  ) : null}
                  <MaterialBody material={material} />
                </div>
              </article>
            ))}
          </div>
        )}
      </section>

      <nav className="student-lesson-nav" aria-label="Lesson navigation">
        {previous ? (
          <Link className="outline-button" href={previous.href}>
            <ArrowLeft /> {previous.title}
          </Link>
        ) : (
          <span />
        )}
        {next ? (
          <Link className="button" href={next.href}>
            {next.title} <ArrowRight />
          </Link>
        ) : (
          <Link className="outline-button" href={`/student/courses/${course.courseCode}`}>
            Back to course outline
          </Link>
        )}
      </nav>
    </section>
  )
}
