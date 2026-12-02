/**
 * Client-safe display helpers for student course pages (plain words, no jargon).
 */

import type { StudentLearningCourse } from "@/types"

export type CourseLearningState = "completed" | "in_progress" | "not_started" | "no_lessons"

export function courseLearningState(course: StudentLearningCourse): CourseLearningState {
  if (course.enrollmentStatus === "completed") return "completed"
  if (course.publishedLessonCount === 0) return "no_lessons"
  if (course.completedLessonCount >= course.publishedLessonCount) return "completed"
  if (course.completedLessonCount > 0 || course.lastActivityAt) return "in_progress"
  return "not_started"
}

export const STATE_LABEL: Record<CourseLearningState, string> = {
  completed: "Completed",
  in_progress: "In progress",
  not_started: "Not started",
  no_lessons: "Lessons coming soon",
}

/** The one action a student should take next on this course. */
export function primaryActionLabel(state: CourseLearningState): string {
  switch (state) {
    case "completed":
      return "Review course"
    case "in_progress":
      return "Continue"
    case "not_started":
      return "Start course"
    default:
      return "View course"
  }
}

export function levelLabel(level: string | null): string | null {
  if (!level) return null
  const match = /^year_(\d)$/.exec(level)
  return match ? `Year ${match[1]}` : level
}

export function courseTypeLabel(type: string | null): string | null {
  if (type === "core") return "Core course"
  if (type === "elective") return "Elective"
  return null
}

export function academicTitleLabel(title: string | null): string | null {
  if (!title) return null
  return title
    .split("_")
    .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
    .join(" ")
}

export function lessonsLabel(count: number): string {
  return `${count} lesson${count === 1 ? "" : "s"}`
}

/** Most relevant course to resume: latest activity among unfinished courses, else first not started. */
export function pickResumeCourse(courses: StudentLearningCourse[]): StudentLearningCourse | null {
  const unfinished = courses.filter((c) => {
    const state = courseLearningState(c)
    return state === "in_progress" || state === "not_started"
  })
  const active = unfinished
    .filter((c) => c.lastActivityAt)
    .sort((a, b) => (b.lastActivityAt ?? "").localeCompare(a.lastActivityAt ?? ""))
  return active[0] ?? unfinished[0] ?? null
}
