'use client'

import { CheckCircle2, ChevronDown, Circle, PlayCircle } from 'lucide-react'
import Link from 'next/link'
import { useEffect, useMemo, useState } from 'react'

import { lessonTypeLabel } from '@/lib/learning/content-shared'
import type {
  LearningModule,
  StudentLessonNavItem,
  StudentLessonProgress,
} from '@/types'

function moduleProgress(
  module: LearningModule,
  progressByLesson: Record<string, StudentLessonProgress>,
) {
  const total = module.lessons.length
  const completed = module.lessons.filter(
    (lesson) => progressByLesson[lesson.id]?.status === 'completed',
  ).length
  return { total, completed }
}

export function StudentLearningOutline({
  modules,
  lessonNav,
  progressByLesson,
  currentLessonId = null,
  onNavigate,
}: {
  modules: LearningModule[]
  lessonNav: StudentLessonNavItem[]
  progressByLesson: Record<string, StudentLessonProgress>
  currentLessonId?: string | null
  /** Called after a lesson link is activated (e.g. close mobile drawer). */
  onNavigate?: () => void
}) {
  const currentModuleId = useMemo(() => {
    if (!currentLessonId) return null
    return lessonNav.find((item) => item.id === currentLessonId)?.moduleId ?? null
  }, [currentLessonId, lessonNav])

  const [expanded, setExpanded] = useState<Record<string, boolean>>(() => {
    const initial: Record<string, boolean> = {}
    for (const mod of modules) {
      initial[mod.id] = currentModuleId ? mod.id === currentModuleId : true
    }
    return initial
  })

  useEffect(() => {
    if (!currentModuleId) return
    setExpanded((prev) =>
      prev[currentModuleId] ? prev : { ...prev, [currentModuleId]: true },
    )
  }, [currentModuleId])

  if (modules.length === 0) {
    return (
      <div className="student-learn-outline-empty">
        <strong>No published lessons yet</strong>
        <span>Published content will appear here when available.</span>
      </div>
    )
  }

  return (
    <nav className="student-learn-outline" aria-label="Course contents">
      {modules.map((module) => {
        const { total, completed } = moduleProgress(module, progressByLesson)
        const isOpen = expanded[module.id] !== false
        return (
          <div className="student-learn-module" key={module.id}>
            <button
              type="button"
              className="student-learn-module-toggle"
              aria-expanded={isOpen}
              onClick={() =>
                setExpanded((prev) => ({ ...prev, [module.id]: !isOpen }))
              }
            >
              <span className="student-learn-module-meta">
                <span className="student-learn-module-label">
                  Module {module.sortOrder}
                </span>
                <span className="student-learn-module-title">{module.title}</span>
                <span className="student-learn-module-progress">
                  {completed}/{total}
                </span>
              </span>
              <ChevronDown
                className={
                  isOpen
                    ? 'student-learn-chevron open'
                    : 'student-learn-chevron'
                }
                aria-hidden
              />
            </button>
            {isOpen ? (
              <ul className="student-learn-lesson-list">
                {module.lessons.map((lesson) => {
                  const status = progressByLesson[lesson.id]?.status
                  const done = status === 'completed'
                  const inProgress = status === 'in_progress'
                  const current = lesson.id === currentLessonId
                  const href =
                    lessonNav.find((item) => item.id === lesson.id)?.href ??
                    '#'
                  return (
                    <li key={lesson.id}>
                      <Link
                        href={href}
                        className={
                          current
                            ? 'student-learn-lesson-link current'
                            : 'student-learn-lesson-link'
                        }
                        aria-current={current ? 'page' : undefined}
                        onClick={() => onNavigate?.()}
                      >
                        <span className="student-learn-lesson-status" aria-hidden>
                          {done ? (
                            <CheckCircle2 className="done" />
                          ) : current || inProgress ? (
                            <PlayCircle className="active" />
                          ) : (
                            <Circle />
                          )}
                        </span>
                        <span className="student-learn-lesson-copy">
                          <strong>{lesson.title}</strong>
                          <span>
                            {lessonTypeLabel(lesson.lessonType)}
                            {done
                              ? ' · Completed'
                              : inProgress
                                ? ' · In progress'
                                : ''}
                          </span>
                        </span>
                      </Link>
                    </li>
                  )
                })}
              </ul>
            ) : null}
          </div>
        )
      })}
    </nav>
  )
}
