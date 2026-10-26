'use client'

import { BookOpen, ChevronDown, ChevronUp, FileText, Link2, Video } from 'lucide-react'
import { useRouter } from 'next/navigation'
import { useState, useTransition, type FormEvent } from 'react'

import { Modal } from '@/components/shared/modal'
import { Notice } from '@/components/shared/notice'
import { StatusBadge } from '@/components/shared/status-badge'
import {
  createLesson,
  createMaterial,
  createModule,
  reorderLesson,
  reorderMaterial,
  reorderModule,
  setLessonPublished,
  updateLesson,
  updateMaterial,
  updateModule,
} from '@/lib/learning/content-actions'
import {
  CONTENT_TYPE_OPTIONS,
  DB_LESSON_TYPES,
  lessonTypeLabel,
  materialSourceMode,
  materialTypeLabel,
} from '@/lib/learning/content-shared'
import type {
  DbLessonType,
  DbMaterialType,
  LearningLesson,
  LearningMaterial,
  LearningModule,
} from '@/types'

function MaterialContentFields({
  pending,
  initial,
}: {
  pending: boolean
  initial?: LearningMaterial
}) {
  const [contentType, setContentType] = useState<DbMaterialType>(
    initial?.materialType ?? 'video',
  )
  const mode = materialSourceMode(contentType)

  return (
    <>
      <label>
        Content type
        <select
          name="materialType"
          disabled={pending}
          value={contentType}
          onChange={(event) => setContentType(event.target.value as DbMaterialType)}
        >
          {CONTENT_TYPE_OPTIONS.map((type) => (
            <option key={type} value={type}>
              {materialTypeLabel(type)}
            </option>
          ))}
        </select>
      </label>
      {mode === 'video' ? (
        <>
          <label key="video-external" className="full-field">
            Video URL (YouTube or Vimeo)
            <input
              name="externalUrl"
              disabled={pending}
              defaultValue={initial?.externalUrl ?? ''}
              placeholder="https://www.youtube.com/watch?v=… or https://vimeo.com/…"
            />
          </label>
          <label key="video-file" className="full-field">
            Direct video file URL (optional)
            <input
              name="fileUrl"
              disabled={pending}
              defaultValue={initial?.fileUrl ?? ''}
              placeholder="https://…/lecture.mp4"
            />
            <span className="provision-password-hint">
              Use only when you already have a public https video file link. PPC file upload /
              Storage is not configured in this form.
            </span>
          </label>
        </>
      ) : null}
      {mode === 'text' ? (
        <label key="text-fields" className="full-field">
          Reading content
          <textarea
            name="content"
            required
            disabled={pending}
            defaultValue={initial?.content ?? ''}
            placeholder="Write the lesson reading or notes students should see."
            rows={8}
          />
        </label>
      ) : null}
      {mode === 'file' ? (
        <label key="file-fields" className="full-field">
          File URL
          <input
            name="fileUrl"
            required
            disabled={pending}
            defaultValue={initial?.fileUrl ?? ''}
            placeholder="https://…/document.pdf"
          />
          <span className="provision-password-hint">
            Paste a real https link to the PDF or document. Upload to Supabase Storage is not
            available here yet — do not enter a fake path.
          </span>
        </label>
      ) : null}
      {mode === 'external_link' ? (
        <label key="link-fields" className="full-field">
          Link URL
          <input
            name="externalUrl"
            type="url"
            required
            disabled={pending}
            defaultValue={initial?.externalUrl ?? ''}
            placeholder="https://…"
          />
        </label>
      ) : null}
    </>
  )
}

type ModalState =
  | { kind: 'module'; module?: LearningModule }
  | { kind: 'lesson'; moduleId: string; lesson?: LearningLesson }
  | { kind: 'material'; lessonId: string; material?: LearningMaterial }
  | null

function LessonIcon({ type }: { type: DbLessonType }) {
  if (type === 'video') return <Video aria-hidden />
  if (type === 'pdf') return <FileText aria-hidden />
  return <BookOpen aria-hidden />
}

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
  const [openModules, setOpenModules] = useState<string[]>(() =>
    initialModules.slice(0, 2).map((m) => m.id),
  )
  const [openLessons, setOpenLessons] = useState<string[]>([])
  const [modal, setModal] = useState<ModalState>(null)
  const [notice, setNotice] = useState<{ text: string; tone: 'success' | 'error' } | null>(
    null,
  )
  const [formError, setFormError] = useState('')

  const modules = initialModules

  function toggleModule(id: string) {
    setOpenModules((current) =>
      current.includes(id) ? current.filter((item) => item !== id) : [...current, id],
    )
  }

  function toggleLessonMaterials(id: string) {
    setOpenLessons((current) =>
      current.includes(id) ? current.filter((item) => item !== id) : [...current, id],
    )
  }

  function runAction(
    action: (formData: FormData) => Promise<{ ok: boolean; message: string }>,
    formData: FormData,
    closeModal = true,
  ) {
    setFormError('')
    setNotice(null)
    startTransition(async () => {
      const result = await action(formData)
      if (!result.ok) {
        if (closeModal && modal) setFormError(result.message)
        else setNotice({ tone: 'error', text: result.message })
        return
      }
      if (closeModal) setModal(null)
      setNotice({ tone: 'success', text: result.message })
      router.refresh()
    })
  }

  function handleModuleSubmit(event: FormEvent<HTMLFormElement>, existing?: LearningModule) {
    event.preventDefault()
    const formData = new FormData(event.currentTarget)
    formData.set('courseId', courseId)
    if (existing) formData.set('moduleId', existing.id)
    runAction(existing ? updateModule : createModule, formData)
  }

  function handleLessonSubmit(
    event: FormEvent<HTMLFormElement>,
    moduleId: string,
    existing?: LearningLesson,
  ) {
    event.preventDefault()
    const formData = new FormData(event.currentTarget)
    formData.set('moduleId', moduleId)
    if (existing) formData.set('lessonId', existing.id)
    runAction(existing ? updateLesson : createLesson, formData)
  }

  function handleMaterialSubmit(
    event: FormEvent<HTMLFormElement>,
    lessonId: string,
    existing?: LearningMaterial,
  ) {
    event.preventDefault()
    const formData = new FormData(event.currentTarget)
    formData.set('lessonId', lessonId)
    if (existing) formData.set('materialId', existing.id)
    const required = event.currentTarget.querySelector<HTMLInputElement>('input[name="isRequired"]')
    formData.set('isRequired', required?.checked ? 'true' : 'false')
    runAction(existing ? updateMaterial : createMaterial, formData)
  }

  function moveModule(moduleId: string, direction: 'up' | 'down') {
    const formData = new FormData()
    formData.set('moduleId', moduleId)
    formData.set('direction', direction)
    runAction(reorderModule, formData, false)
  }

  function moveLesson(lessonId: string, direction: 'up' | 'down') {
    const formData = new FormData()
    formData.set('lessonId', lessonId)
    formData.set('direction', direction)
    runAction(reorderLesson, formData, false)
  }

  function moveMaterial(materialId: string, direction: 'up' | 'down') {
    const formData = new FormData()
    formData.set('materialId', materialId)
    formData.set('direction', direction)
    runAction(reorderMaterial, formData, false)
  }

  function togglePublish(lesson: LearningLesson) {
    const formData = new FormData()
    formData.set('lessonId', lesson.id)
    formData.set('isPublished', lesson.isPublished ? 'false' : 'true')
    runAction(setLessonPublished, formData, false)
  }

  return (
    <section className={`course-content-panel ${variant === 'admin' ? 'admin-content-editor' : ''}`}>
      <div className="course-content-heading">
        <div>
          <div className="eyebrow">Course structure</div>
          <h2>Course Content</h2>
          <p>
            {courseCode}: Modules → Lessons → Content. Add video, reading, PDF, or links to each
            lesson. Publish a lesson when students should see it.
          </p>
        </div>
        <button
          className="button"
          type="button"
          disabled={pending || Boolean(loadError)}
          onClick={() => {
            setFormError('')
            setModal({ kind: 'module' })
          }}
        >
          + Add Module
        </button>
      </div>

      {notice ? <Notice tone={notice.tone}>{notice.text}</Notice> : null}
      {loadError ? <Notice tone="error">{loadError}</Notice> : null}

      {!loadError && modules.length === 0 ? (
        <div className="lesson-empty content-editor-empty">
          <strong>No modules yet</strong>
          <span>Add the first module to start building this course.</span>
        </div>
      ) : null}

      {!loadError ? (
        <div className="module-list">
          {modules.map((module, moduleIndex) => (
            <article className="module-card" key={module.id}>
              <div className="module-heading-row">
                <button
                  className="module-heading"
                  type="button"
                  onClick={() => toggleModule(module.id)}
                  aria-expanded={openModules.includes(module.id)}
                >
                  <span className="module-chevron">
                    {openModules.includes(module.id) ? '⌄' : '›'}
                  </span>
                  <span className="module-number">Module {module.sortOrder}</span>
                  <span className="module-title">{module.title}</span>
                  <span className="module-count">{module.lessons.length} lessons</span>
                  <span className="module-status">
                    {module.lessons.length ? 'Active' : 'Empty'}
                  </span>
                </button>
                <div className="module-heading-actions">
                  <button
                    className="outline-button compact-icon-button"
                    type="button"
                    disabled={pending || moduleIndex === 0}
                    aria-label={`Move ${module.title} up`}
                    onClick={() => moveModule(module.id, 'up')}
                  >
                    <ChevronUp />
                  </button>
                  <button
                    className="outline-button compact-icon-button"
                    type="button"
                    disabled={pending || moduleIndex === modules.length - 1}
                    aria-label={`Move ${module.title} down`}
                    onClick={() => moveModule(module.id, 'down')}
                  >
                    <ChevronDown />
                  </button>
                  <button
                    className="text-link"
                    type="button"
                    disabled={pending}
                    onClick={() => {
                      setFormError('')
                      setModal({ kind: 'module', module })
                    }}
                  >
                    Edit
                  </button>
                </div>
              </div>
              {openModules.includes(module.id) ? (
                <div className="lesson-list">
                  {module.description ? (
                    <p className="panel-muted content-module-description">{module.description}</p>
                  ) : null}
                  {module.lessons.length ? (
                    module.lessons.map((lesson, lessonIndex) => (
                      <div key={lesson.id}>
                        <div className="lesson-row">
                          <span className="lesson-type-icon">
                            <LessonIcon type={lesson.lessonType} />
                          </span>
                          <div className="lesson-copy">
                            <strong>{lesson.title}</strong>
                            <span>
                              {lessonTypeLabel(lesson.lessonType)} · Order {lesson.sortOrder} ·{' '}
                              {lesson.materials.length} content item
                              {lesson.materials.length === 1 ? '' : 's'}
                            </span>
                          </div>
                          <StatusBadge
                            variant="lesson-status"
                            status={lesson.isPublished ? 'Published' : 'Draft'}
                          />
                          <button
                            className="text-link"
                            type="button"
                            disabled={pending}
                            onClick={() => {
                              setFormError('')
                              setModal({ kind: 'lesson', moduleId: module.id, lesson })
                            }}
                          >
                            Edit
                          </button>
                          <button
                            className="more-button"
                            type="button"
                            aria-label={`More options for ${lesson.title}`}
                            disabled={pending}
                            onClick={() => toggleLessonMaterials(lesson.id)}
                          >
                            {openLessons.includes(lesson.id) ? '−' : '+'}
                          </button>
                        </div>
                        <div className="lesson-inline-actions">
                          <button
                            className="outline-button compact-icon-button"
                            type="button"
                            disabled={pending || lessonIndex === 0}
                            aria-label={`Move ${lesson.title} up`}
                            onClick={() => moveLesson(lesson.id, 'up')}
                          >
                            <ChevronUp />
                          </button>
                          <button
                            className="outline-button compact-icon-button"
                            type="button"
                            disabled={pending || lessonIndex === module.lessons.length - 1}
                            aria-label={`Move ${lesson.title} down`}
                            onClick={() => moveLesson(lesson.id, 'down')}
                          >
                            <ChevronDown />
                          </button>
                          <button
                            className="outline-button"
                            type="button"
                            disabled={pending}
                            onClick={() => togglePublish(lesson)}
                          >
                            {lesson.isPublished ? 'Unpublish' : 'Publish'}
                          </button>
                          <button
                            className="outline-button"
                            type="button"
                            disabled={pending}
                            onClick={() => {
                              setFormError('')
                              setModal({ kind: 'material', lessonId: lesson.id })
                              setOpenLessons((current) =>
                                current.includes(lesson.id) ? current : [...current, lesson.id],
                              )
                            }}
                          >
                            + Add Content
                          </button>
                        </div>
                        {openLessons.includes(lesson.id) ? (
                          <div className="material-list">
                            {lesson.materials.length === 0 ? (
                              <div className="lesson-empty">
                                <strong>No content yet</strong>
                                <span>
                                  Add a video, reading, PDF/document, or external link. One item is
                                  enough.
                                </span>
                              </div>
                            ) : (
                              lesson.materials.map((material, materialIndex) => (
                                <div className="material-row" key={material.id}>
                                  <span className="lesson-type-icon">
                                    {material.materialType === 'external_link' ? (
                                      <Link2 aria-hidden />
                                    ) : material.materialType === 'video' ? (
                                      <Video aria-hidden />
                                    ) : (
                                      <FileText aria-hidden />
                                    )}
                                  </span>
                                  <div className="lesson-copy">
                                    <strong>{material.title}</strong>
                                    <span>
                                      {materialTypeLabel(material.materialType)} · Order{' '}
                                      {material.sortOrder}
                                      {material.isRequired ? ' · Required' : ''}
                                    </span>
                                  </div>
                                  <button
                                    className="outline-button compact-icon-button"
                                    type="button"
                                    disabled={pending || materialIndex === 0}
                                    aria-label={`Move ${material.title} up`}
                                    onClick={() => moveMaterial(material.id, 'up')}
                                  >
                                    <ChevronUp />
                                  </button>
                                  <button
                                    className="outline-button compact-icon-button"
                                    type="button"
                                    disabled={
                                      pending || materialIndex === lesson.materials.length - 1
                                    }
                                    aria-label={`Move ${material.title} down`}
                                    onClick={() => moveMaterial(material.id, 'down')}
                                  >
                                    <ChevronDown />
                                  </button>
                                  <button
                                    className="text-link"
                                    type="button"
                                    disabled={pending}
                                    onClick={() => {
                                      setFormError('')
                                      setModal({
                                        kind: 'material',
                                        lessonId: lesson.id,
                                        material,
                                      })
                                    }}
                                  >
                                    Edit
                                  </button>
                                </div>
                              ))
                            )}
                          </div>
                        ) : null}
                      </div>
                    ))
                  ) : (
                    <div className="lesson-empty">
                      <strong>No lessons yet</strong>
                      <span>Add your first lesson to this module.</span>
                    </div>
                  )}
                  <button
                    className="add-lesson-button"
                    type="button"
                    disabled={pending}
                    onClick={() => {
                      setFormError('')
                      setModal({ kind: 'lesson', moduleId: module.id })
                    }}
                  >
                    + Add Lesson
                  </button>
                </div>
              ) : null}
            </article>
          ))}
        </div>
      ) : null}

      {modal ? (
        <Modal
          onClose={pending ? () => undefined : () => setModal(null)}
          showClose={!pending}
          closeOnBackdrop={!pending}
          labelledBy="content-modal-title"
        >
          {modal.kind === 'module' ? (
            <>
              <div className="eyebrow orange-text">Course content</div>
              <h2 id="content-modal-title">
                {modal.module ? 'Edit Module' : 'Add Module'}
              </h2>
              {formError ? (
                <Notice tone="error" className="provision-form-notice">
                  {formError}
                </Notice>
              ) : null}
              <form onSubmit={(event) => handleModuleSubmit(event, modal.module)}>
                <div className="course-form-grid">
                  <label className="full-field">
                    Module title
                    <input
                      name="title"
                      required
                      disabled={pending}
                      defaultValue={modal.module?.title ?? ''}
                      placeholder="e.g. Introduction"
                    />
                  </label>
                  <label>
                    Order
                    <input
                      name="sortOrder"
                      type="number"
                      min={1}
                      disabled={pending}
                      defaultValue={
                        modal.module?.sortOrder ??
                        (modules.length ? Math.max(...modules.map((m) => m.sortOrder)) + 1 : 1)
                      }
                    />
                  </label>
                  <label className="full-field">
                    Description
                    <textarea
                      name="description"
                      disabled={pending}
                      defaultValue={modal.module?.description ?? ''}
                      placeholder="Optional module summary"
                    />
                  </label>
                </div>
                <div className="modal-actions">
                  <button
                    className="outline-button"
                    type="button"
                    disabled={pending}
                    onClick={() => setModal(null)}
                  >
                    Cancel
                  </button>
                  <button className="button" type="submit" disabled={pending}>
                    {pending ? 'Saving…' : modal.module ? 'Save Module' : 'Create Module'}
                  </button>
                </div>
              </form>
            </>
          ) : null}

          {modal.kind === 'lesson' ? (
            <>
              <div className="eyebrow orange-text">Course content</div>
              <h2 id="content-modal-title">
                {modal.lesson ? 'Edit Lesson' : 'Add Lesson'}
              </h2>
              <p className="modal-muted">
                A lesson holds one or more content items (video, reading, PDF, or links). Save as
                draft until the content is ready, then publish.
              </p>
              {formError ? (
                <Notice tone="error" className="provision-form-notice">
                  {formError}
                </Notice>
              ) : null}
              <form
                onSubmit={(event) => handleLessonSubmit(event, modal.moduleId, modal.lesson)}
              >
                <div className="course-form-grid">
                  <label className="full-field">
                    Lesson title
                    <input
                      name="title"
                      required
                      disabled={pending}
                      defaultValue={modal.lesson?.title ?? ''}
                      placeholder="e.g. What Is Pharmacy?"
                    />
                  </label>
                  <label>
                    Catalog label
                    <select
                      name="lessonType"
                      disabled={pending}
                      defaultValue={modal.lesson?.lessonType ?? 'mixed'}
                    >
                      {DB_LESSON_TYPES.map((type) => (
                        <option key={type} value={type}>
                          {lessonTypeLabel(type)}
                        </option>
                      ))}
                    </select>
                    <span className="provision-password-hint">
                      Outline hint only. Actual learning content is added with + Add Content.
                      Prefer Mixed when a lesson will include more than one content type.
                    </span>
                  </label>
                  <label>
                    Order
                    <input
                      name="sortOrder"
                      type="number"
                      min={1}
                      disabled={pending}
                      defaultValue={
                        modal.lesson?.sortOrder ??
                        (() => {
                          const parent = modules.find((m) => m.id === modal.moduleId)
                          const max = parent?.lessons.reduce(
                            (n, lesson) => Math.max(n, lesson.sortOrder),
                            0,
                          )
                          return (max ?? 0) + 1
                        })()
                      }
                    />
                  </label>
                  <label>
                    Status
                    <select
                      name="isPublished"
                      disabled={pending}
                      defaultValue={modal.lesson?.isPublished ? 'published' : 'draft'}
                    >
                      <option value="draft">Draft</option>
                      <option value="published">Published</option>
                    </select>
                  </label>
                  <label className="full-field">
                    Description
                    <textarea
                      name="description"
                      disabled={pending}
                      defaultValue={modal.lesson?.description ?? ''}
                      placeholder="Optional short description for students"
                    />
                  </label>
                </div>
                <div className="modal-actions">
                  <button
                    className="outline-button"
                    type="button"
                    disabled={pending}
                    onClick={() => setModal(null)}
                  >
                    Cancel
                  </button>
                  <button className="button" type="submit" disabled={pending}>
                    {pending ? 'Saving…' : modal.lesson ? 'Save Lesson' : 'Create Lesson'}
                  </button>
                </div>
              </form>
            </>
          ) : null}

          {modal.kind === 'material' ? (
            <>
              <div className="eyebrow orange-text">Lesson content</div>
              <h2 id="content-modal-title">
                {modal.material ? 'Edit Content' : 'Add Content'}
              </h2>
              <p className="modal-muted">
                Choose one content type. Only the fields for that type are required. You can add
                more items later (for example video + reading).
              </p>
              {formError ? (
                <Notice tone="error" className="provision-form-notice">
                  {formError}
                </Notice>
              ) : null}
              <form
                onSubmit={(event) =>
                  handleMaterialSubmit(event, modal.lessonId, modal.material)
                }
              >
                <div className="course-form-grid">
                  <label className="full-field">
                    Title
                    <input
                      name="title"
                      required
                      disabled={pending}
                      defaultValue={modal.material?.title ?? ''}
                      placeholder="e.g. Lecture video"
                    />
                  </label>
                  <MaterialContentFields pending={pending} initial={modal.material} />
                  <label>
                    Order
                    <input
                      name="sortOrder"
                      type="number"
                      min={1}
                      disabled={pending}
                      defaultValue={
                        modal.material?.sortOrder ??
                        (() => {
                          const lesson = modules
                            .flatMap((m) => m.lessons)
                            .find((l) => l.id === modal.lessonId)
                          const max = lesson?.materials.reduce(
                            (n, material) => Math.max(n, material.sortOrder),
                            0,
                          )
                          return (max ?? 0) + 1
                        })()
                      }
                    />
                  </label>
                  <label className="full-field content-checkbox-field">
                    <input
                      name="isRequired"
                      type="checkbox"
                      disabled={pending}
                      defaultChecked={modal.material?.isRequired ?? false}
                    />
                    Required content
                  </label>
                </div>
                <div className="modal-actions">
                  <button
                    className="outline-button"
                    type="button"
                    disabled={pending}
                    onClick={() => setModal(null)}
                  >
                    Cancel
                  </button>
                  <button className="button" type="submit" disabled={pending}>
                    {pending ? 'Saving…' : modal.material ? 'Save Content' : 'Add Content'}
                  </button>
                </div>
              </form>
            </>
          ) : null}
        </Modal>
      ) : null}
    </section>
  )
}
