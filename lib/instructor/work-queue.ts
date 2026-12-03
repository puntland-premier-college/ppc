/**
 * Instructor "to mark" queue: assignment submissions and exam attempts waiting for a mark.
 * Session client + RLS only; never falls back to mock data.
 */

import { cache } from "react"

import { listInstructorAssignments } from "@/lib/assignments/queries"
import { createClient } from "@/lib/supabase/server"

export type MarkingItem = {
  key: string
  kind: "Assignment" | "Exam"
  title: string
  courseCode: string
  detail: string
  pending: number
  href: string
}

type Row = Record<string, unknown>
const one = (v: unknown): Row | null => (Array.isArray(v) ? ((v[0] as Row) ?? null) : ((v as Row) ?? null))

export const listInstructorMarkingQueue = cache(
  async (): Promise<{ ok: true; items: MarkingItem[] } | { ok: false; message: string }> => {
    try {
      const assignments = await listInstructorAssignments()
      const items: MarkingItem[] = []
      if (assignments.ok) {
        for (const a of assignments.items) {
          if (a.pendingGradeCount > 0) {
            items.push({
              key: `a-${a.id}`,
              kind: "Assignment",
              title: a.title,
              courseCode: a.courseCode,
              detail: a.dueDate ? `Due ${a.dueLabel}` : "No due date",
              pending: a.pendingGradeCount,
              href: `/instructor/assignments/${a.id}`,
            })
          }
        }
      }

      const supabase = await createClient()
      const { data } = await supabase
        .from("exam_attempts")
        .select("exam_id, exams ( id, title, course_offerings ( courses ( code ) ) )")
        .eq("status", "submitted")
      const byExam = new Map<string, MarkingItem>()
      for (const row of (data ?? []) as Row[]) {
        const exam = one(row.exams)
        const id = String(row.exam_id)
        const existing = byExam.get(id)
        if (existing) {
          existing.pending += 1
          continue
        }
        byExam.set(id, {
          key: `e-${id}`,
          kind: "Exam",
          title: exam?.title ? String(exam.title) : "Exam",
          courseCode: String(one(one(exam?.course_offerings)?.courses)?.code ?? ""),
          detail: "Answers waiting to be marked",
          pending: 1,
          href: `/instructor/exams/${id}/submissions`,
        })
      }
      items.push(...byExam.values())
      items.sort((x, y) => y.pending - x.pending)
      if (!assignments.ok && items.length === 0) {
        return { ok: false, message: "Your marking queue could not be loaded." }
      }
      return { ok: true, items }
    } catch {
      return { ok: false, message: "Your marking queue could not be loaded." }
    }
  },
)
