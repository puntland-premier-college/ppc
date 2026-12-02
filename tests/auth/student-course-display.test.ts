import { describe, expect, it } from "vitest"

import {
  academicTitleLabel,
  courseLearningState,
  courseTypeLabel,
  levelLabel,
  pickResumeCourse,
  primaryActionLabel,
} from "@/lib/student/course-display"
import type { StudentLearningCourse } from "@/types"

function course(over: Partial<StudentLearningCourse>): StudentLearningCourse {
  return {
    courseEnrollmentId: "ce",
    enrollmentId: "e",
    offeringId: "o",
    courseId: "c",
    courseCode: "DIT101",
    title: "Intro",
    description: null,
    enrollmentStatus: "enrolled",
    offeringStatus: "active",
    programCode: "DIT",
    programName: "Diploma in IT",
    placement: "2026–2027 — Semester 1",
    publishedLessonCount: 5,
    completedLessonCount: 0,
    progressPercent: 0,
    continueLessonId: null,
    continueLessonTitle: null,
    continueHref: null,
    accent: "navy",
    shortDescription: null,
    credits: 3,
    level: "year_1",
    courseType: "core",
    language: "English",
    durationWeeks: null,
    coverUrl: null,
    instructorName: null,
    instructorTitle: null,
    lastActivityAt: null,
    ...over,
  }
}

describe("course learning state", () => {
  it("covers every state a student can see", () => {
    expect(courseLearningState(course({ publishedLessonCount: 0 }))).toBe("no_lessons")
    expect(courseLearningState(course({}))).toBe("not_started")
    expect(courseLearningState(course({ completedLessonCount: 1 }))).toBe("in_progress")
    expect(courseLearningState(course({ lastActivityAt: "2026-12-02T08:00:00Z" }))).toBe("in_progress")
    expect(courseLearningState(course({ completedLessonCount: 5 }))).toBe("completed")
    expect(courseLearningState(course({ enrollmentStatus: "completed", publishedLessonCount: 0 }))).toBe("completed")
  })

  it("gives one clear action per state", () => {
    expect(primaryActionLabel("not_started")).toBe("Start course")
    expect(primaryActionLabel("in_progress")).toBe("Continue")
    expect(primaryActionLabel("completed")).toBe("Review course")
  })
})

describe("resume course", () => {
  it("prefers the most recently active unfinished course", () => {
    const a = course({ courseCode: "A", completedLessonCount: 1, lastActivityAt: "2026-12-01T08:00:00Z" })
    const b = course({ courseCode: "B", completedLessonCount: 1, lastActivityAt: "2026-12-02T08:00:00Z" })
    const done = course({ courseCode: "C", completedLessonCount: 5, lastActivityAt: "2026-12-03T08:00:00Z" })
    expect(pickResumeCourse([a, b, done])?.courseCode).toBe("B")
  })

  it("falls back to a course not started, and ignores courses without lessons", () => {
    const empty = course({ courseCode: "E", publishedLessonCount: 0 })
    const fresh = course({ courseCode: "F" })
    expect(pickResumeCourse([empty, fresh])?.courseCode).toBe("F")
    expect(pickResumeCourse([empty])).toBeNull()
  })
})

describe("labels", () => {
  it("turns database codes into plain words", () => {
    expect(levelLabel("year_2")).toBe("Year 2")
    expect(courseTypeLabel("elective")).toBe("Elective")
    expect(courseTypeLabel(null)).toBeNull()
    expect(academicTitleLabel("senior_lecturer")).toBe("Senior Lecturer")
  })
})
