'use client'

import {
  ArrowLeft,
  ArrowRight,
  BookOpen,
  CheckCircle2,
  Copy,
  ExternalLink,
  FileText,
  Link2,
  List,
  Video,
  X,
} from 'lucide-react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { useEffect, useMemo, useRef, useState, useTransition } from 'react'

import { Notice } from '@/components/shared/notice'
import { StudentLearningOutline } from '@/components/student/courses/learning-outline'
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

type ContentTab = 'about' | 'resources'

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
      <div className="slp-video">
        <div className="slp-video-frame">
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
          <div className="slp-material-links">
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
      <div className="slp-material-links">
        <a className="text-link" href={safeHref} target="_blank" rel="noopener noreferrer">
          Open video externally
        </a>
        <span className="panel-muted slp-video-note">
          This video host cannot be embedded securely in PPC. Open it in a new tab to watch.
        </span>
      </div>
    )
  }

  const fileHref = material.fileUrl ? safeExternalHref(material.fileUrl) : null
  if (fileHref) {
    return (
      <div className="slp-material-links">
        <a className="text-link" href={fileHref} target="_blank" rel="noopener noreferrer">
          Open video file
        </a>
      </div>
    )
  }

  return (
    <p className="panel-muted slp-material-empty">This video item has no playable URL yet.</p>
  )
}

function FileMaterialBody({
  material,
  label,
}: {
  material: LearningMaterial
  label: string
}) {
  const href = material.fileSignedUrl || (material.fileUrl ? safeExternalHref(material.fileUrl) : null)
  if (!href) {
    return (
      <p className="panel-muted slp-material-empty">
        No valid file URL is available for this {label.toLowerCase()}.
      </p>
    )
  }
  return (
    <div className="slp-material-links">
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
      <p className="panel-muted slp-material-empty">
        This external link is missing or not a valid http(s) URL.
      </p>
    )
  }
  return (
    <div className="slp-material-links">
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
        <div className="slp-reading">{material.content}</div>
      ) : (
        <p className="panel-muted slp-material-empty">No reading content was provided.</p>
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

function HeroStage({ materials }: { materials: LearningMaterial[] }) {
  const primaryVideo = materials.find((item) => item.materialType === 'video')
  if (primaryVideo) {
    return (
      <div className="slp-stage">
        <VideoMaterialBody material={primaryVideo} />
      </div>
    )
  }

  const primary = materials[0]
  if (!primary) {
    return (
      <div className="slp-stage slp-stage-empty">
        <BookOpen aria-hidden />
        <strong>No content added yet</strong>
        <span>
          This lesson is published, but the instructor has not attached learning content yet.
        </span>
      </div>
    )
  }

  return (
    <div className="slp-stage slp-stage-document">
      <div className="slp-stage-document-inner">
        <span className="slp-stage-icon" aria-hidden>
          <MaterialIcon type={primary.materialType} />
        </span>
        <div>
          <strong>{primary.title}</strong>
          <span>{materialTypeLabel(primary.materialType)}</span>
        </div>
        <MaterialBody material={primary} />
      </div>
    </div>
  )
}

export function StudentLessonPlayer({ detail }: { detail: StudentLessonDetail }) {
  const router = useRouter()
  const [pending, startTransition] = useTransition()
  const [notice, setNotice] = useState<{ text: string; tone: 'success' | 'error' } | null>(
    null,
  )
  const [outlineOpen, setOutlineOpen] = useState(false)
  const [copyState, setCopyState] = useState<'idle' | 'copied' | 'failed'>('idle')
  const recordedLessons = useRef<Set<string>>(new Set())

  const { course, module, lesson, materials, progress, previous, next } = detail
  const completed = progress?.status === 'completed'
  const ordered = useMemo(
    () => [...materials].sort((a, b) => a.sortOrder - b.sortOrder),
    [materials],
  )
  const heroVideo = ordered.find((item) => item.materialType === 'video') ?? null
  const resourceMaterials = heroVideo
    ? ordered.filter((item) => item.id !== heroVideo.id)
    : ordered.slice(1)
  const hasAbout = Boolean(lesson.description?.trim())
  const hasResources = resourceMaterials.length > 0
  const showTabs = hasAbout && hasResources
  const [tab, setTab] = useState<ContentTab>(hasAbout ? 'about' : 'resources')

  useEffect(() => {
    setTab(hasAbout ? 'about' : 'resources')
  }, [lesson.id, hasAbout])

  useEffect(() => {
    if (recordedLessons.current.has(detail.lesson.id)) return
    const lessonId = detail.lesson.id
    const record = () => {
      if (recordedLessons.current.has(lessonId)) return
      recordedLessons.current.add(lessonId)
      const formData = new FormData()
      formData.set('lessonId', lessonId)
      void recordLessonAccess(formData).then((result) => {
        if (!result.ok) {
          setNotice({ tone: 'error', text: result.message })
        } else {
          router.refresh()
        }
      })
    }
    // Only count a visit the student can see: a prerendered or background page
    // must not mark the lesson "in progress" or move "Continue" to it.
    const doc = document as Document & { prerendering?: boolean }
    if (doc.prerendering || doc.visibilityState !== 'visible') {
      const onReady = () => {
        if (doc.prerendering || doc.visibilityState !== 'visible') return
        cleanup()
        record()
      }
      const cleanup = () => {
        document.removeEventListener('prerenderingchange', onReady)
        document.removeEventListener('visibilitychange', onReady)
      }
      document.addEventListener('prerenderingchange', onReady)
      document.addEventListener('visibilitychange', onReady)
      return cleanup
    }
    record()
  }, [detail.lesson.id, router])

  useEffect(() => {
    setOutlineOpen(false)
    setCopyState('idle')
  }, [detail.lesson.id])

  useEffect(() => {
    if (!outlineOpen) return
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setOutlineOpen(false)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [outlineOpen])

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

  async function handleCopyLink() {
    try {
      const url = `${window.location.origin}/student/courses/${encodeURIComponent(course.courseCode)}/lessons/${encodeURIComponent(lesson.id)}`
      await navigator.clipboard.writeText(url)
      setCopyState('copied')
      window.setTimeout(() => setCopyState('idle'), 1800)
    } catch {
      setCopyState('failed')
      window.setTimeout(() => setCopyState('idle'), 1800)
    }
  }

  const progressPercent = course.progressPercent
  const courseHref = `/student/courses/${encodeURIComponent(course.courseCode)}`
  const statusLabel = completed
    ? 'Completed'
    : progress?.status === 'in_progress'
      ? 'In progress'
      : 'Not started'

  return (
    <section className="dashboard-content slp">
      <nav className="slp-breadcrumb" aria-label="Breadcrumb">
        <Link href="/student/courses">Courses</Link>
        <span aria-hidden>/</span>
        <Link href={courseHref}>{course.title}</Link>
        <span aria-hidden>/</span>
        <span aria-current="page">{lesson.title}</span>
      </nav>

      <header className="slp-course-header">
        <div className="slp-course-header-main">
          <Link className="slp-back" href={courseHref}>
            <ArrowLeft aria-hidden />
            Back to course
          </Link>
          <p className="slp-course-code">
            {course.courseCode}
            {course.programName ? ` · ${course.programName}` : ''}
          </p>
          <h1>{course.title}</h1>
          {course.description ? <p className="slp-course-desc">{course.description}</p> : null}
        </div>
        <div className="slp-course-header-actions">
          <button
            type="button"
            className="outline-button slp-contents-btn"
            onClick={() => setOutlineOpen(true)}
            aria-expanded={outlineOpen}
            aria-controls="slp-overview-drawer"
          >
            <List aria-hidden />
            Contents
          </button>
          <button
            className="button button-small"
            type="button"
            disabled={pending || completed}
            onClick={handleComplete}
          >
            {pending ? 'Saving…' : completed ? 'Completed' : 'Mark complete'}
          </button>
        </div>
      </header>

      {notice ? <Notice tone={notice.tone}>{notice.text}</Notice> : null}

      <div className="slp-layout">
        <div className="slp-primary">
          <HeroStage materials={ordered} />

          <div className="slp-lesson-card">
            <div className="slp-lesson-heading">
              <div>
                <p className="slp-lesson-kicker">
                  Module {module.sortOrder} · {module.title}
                </p>
                <h2>{lesson.title}</h2>
                <p className="slp-lesson-meta">
                  {statusLabel}
                  {ordered.length
                    ? ` · ${ordered.length} content item${ordered.length === 1 ? '' : 's'}`
                    : ''}
                </p>
              </div>
            </div>

            {showTabs ? (
              <div className="slp-tabs" role="tablist" aria-label="Lesson sections">
                <button
                  type="button"
                  role="tab"
                  aria-selected={tab === 'about'}
                  className={tab === 'about' ? 'active' : undefined}
                  onClick={() => setTab('about')}
                >
                  About
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={tab === 'resources'}
                  className={tab === 'resources' ? 'active' : undefined}
                  onClick={() => setTab('resources')}
                >
                  Resources
                </button>
              </div>
            ) : null}

            <div className="slp-lesson-body" id="student-learn-resources">
              {(!showTabs && hasAbout) || (showTabs && tab === 'about') ? (
                <div className="slp-about">
                  {!showTabs && hasAbout ? <h3>About this lesson</h3> : null}
                  <p>{lesson.description}</p>
                </div>
              ) : null}

              {(!showTabs && hasResources) || (showTabs && tab === 'resources') ? (
                <div className="slp-resources">
                  {!showTabs && hasResources ? <h3>Resources</h3> : null}
                  {resourceMaterials.length === 0 && !heroVideo ? (
                    <div className="slp-empty-inline">
                      <strong>No additional resources</strong>
                      <span>Lesson materials will appear here when available.</span>
                    </div>
                  ) : resourceMaterials.length === 0 ? (
                    <p className="panel-muted">
                      Additional documents and links for this lesson will appear here.
                    </p>
                  ) : (
                    <ul className="slp-resource-list">
                      {resourceMaterials.map((material) => (
                        <li key={material.id}>
                          <article className="slp-resource-item">
                            <span className="slp-resource-icon" aria-hidden>
                              <MaterialIcon type={material.materialType} />
                            </span>
                            <div className="slp-resource-copy">
                              <strong>
                                {material.title}
                                {material.isRequired ? ' · Required' : ''}
                              </strong>
                              <span>{materialTypeLabel(material.materialType)}</span>
                              <MaterialBody material={material} />
                            </div>
                          </article>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              ) : null}

            </div>

            <nav className="slp-lesson-nav" aria-label="Lesson navigation">
              {previous ? (
                <Link className="outline-button" href={previous.href}>
                  <ArrowLeft aria-hidden />
                  Previous
                  <span className="slp-nav-title">{previous.title}</span>
                </Link>
              ) : (
                <span className="outline-button slp-nav-disabled" aria-disabled="true">
                  <ArrowLeft aria-hidden />
                  Previous
                </span>
              )}
              {next ? (
                <Link className="button" href={next.href}>
                  Next
                  <span className="slp-nav-title">{next.title}</span>
                  <ArrowRight aria-hidden />
                </Link>
              ) : (
                <Link className="outline-button" href={courseHref}>
                  Back to course
                </Link>
              )}
            </nav>
          </div>
        </div>

        <aside className="slp-rail" aria-label="Course sidebar">
          <section className="slp-panel">
            <h3>Your Study Progress</h3>
            <div className="slp-progress-value">
              <strong>{progressPercent == null ? '—' : `${progressPercent}%`}</strong>
              <span>
                {course.completedLessonCount} of {course.publishedLessonCount} lessons completed
              </span>
            </div>
            <div
              className="slp-progress-track"
              aria-hidden
            >
              <i style={{ width: `${Math.max(0, Math.min(100, progressPercent ?? 0))}%` }} />
            </div>
            <p className="slp-panel-note">
              Progress updates as you complete published lessons in this course.
            </p>
          </section>

          <section className="slp-panel">
            <h3>Course Tools</h3>
            <div className="slp-tools">
              <button
                type="button"
                className="slp-tool"
                disabled={pending || completed}
                onClick={handleComplete}
              >
                <CheckCircle2 aria-hidden />
                <span>{completed ? 'Completed' : 'Complete'}</span>
              </button>
              <button type="button" className="slp-tool" onClick={handleCopyLink}>
                {copyState === 'copied' ? <Link2 aria-hidden /> : <Copy aria-hidden />}
                <span>
                  {copyState === 'copied'
                    ? 'Copied'
                    : copyState === 'failed'
                      ? 'Copy failed'
                      : 'Copy link'}
                </span>
              </button>
              {hasResources ? (
                <a className="slp-tool" href="#student-learn-resources">
                  <FileText aria-hidden />
                  <span>Materials</span>
                </a>
              ) : null}
            </div>
          </section>

          <section className="slp-panel slp-overview-panel slp-overview-desktop">
            <div className="slp-overview-head">
              <div>
                <h3>Course Overview</h3>
                <p>
                  {course.completedLessonCount}/{course.publishedLessonCount} lessons ·{' '}
                  {progressPercent == null ? '—' : `${progressPercent}%`}
                </p>
              </div>
            </div>
            <div className="slp-overview-scroll">
              <StudentLearningOutline
                modules={detail.modules}
                lessonNav={detail.lessonNav}
                progressByLesson={detail.progressByLesson}
                currentLessonId={lesson.id}
              />
            </div>
          </section>
        </aside>
      </div>

      {outlineOpen ? (
        <button
          type="button"
          className="slp-drawer-backdrop"
          aria-label="Close course contents"
          onClick={() => setOutlineOpen(false)}
        />
      ) : null}

      <aside
        id="slp-overview-drawer"
        className={outlineOpen ? 'slp-overview-drawer open' : 'slp-overview-drawer'}
        aria-label="Course overview"
      >
        <div className="slp-overview-drawer-head">
          <div>
            <h3>Course Overview</h3>
            <p>
              {course.completedLessonCount}/{course.publishedLessonCount} lessons
            </p>
          </div>
          <button
            type="button"
            className="slp-drawer-close"
            onClick={() => setOutlineOpen(false)}
            aria-label="Close course contents"
          >
            <X aria-hidden />
          </button>
        </div>
        <div className="slp-overview-scroll">
          <StudentLearningOutline
            modules={detail.modules}
            lessonNav={detail.lessonNav}
            progressByLesson={detail.progressByLesson}
            currentLessonId={lesson.id}
            onNavigate={() => setOutlineOpen(false)}
          />
        </div>
      </aside>
    </section>
  )
}
