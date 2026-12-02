/**
 * Pure helpers for the instructor exam builder: draft shape, client-side checks
 * (mirroring runUpsertQuestion), and the FormData sent to upsertExamQuestion.
 */

import type { ExamQuestionType, InstructorQuestionView } from "@/types/exam-cbt"

export type Draft = {
  id?: string
  questionType: ExamQuestionType
  prompt: string
  points: string
  options: string[]
  correctIndex: number
  expectedAnswer: string
}

export function blankDraft(type: ExamQuestionType): Draft {
  return {
    questionType: type,
    prompt: '',
    points: type === 'essay' ? '5' : type === 'short_answer' ? '2' : '1',
    options: type === 'true_false' ? ['True', 'False'] : ['', '', '', ''],
    correctIndex: -1,
    expectedAnswer: '',
  }
}

export function draftFrom(q: InstructorQuestionView): Draft {
  const correctIndex = q.correctOptionId ? q.options.findIndex((o) => o.id === q.correctOptionId) : -1
  return {
    id: q.id,
    questionType: q.questionType,
    prompt: q.prompt,
    points: String(q.points),
    options: q.questionType === 'true_false' ? ['True', 'False'] : q.options.map((o) => o.label),
    correctIndex,
    expectedAnswer: q.expectedAnswer ?? '',
  }
}

/** Client-side checks mirroring the server, shown inline before saving. */
export function draftProblems(d: Draft): string[] {
  const problems: string[] = []
  if (!d.prompt.trim()) problems.push('Write the question.')
  const points = Number(d.points)
  if (!(points > 0)) problems.push('Marks must be more than 0.')
  if (d.questionType === 'multiple_choice') {
    const filled = d.options.filter((o) => o.trim())
    if (filled.length < 2) problems.push('Add at least two answer choices.')
    if (d.correctIndex < 0 || !d.options[d.correctIndex]?.trim()) problems.push('Mark the correct answer.')
  }
  if (d.questionType === 'true_false' && (d.correctIndex < 0 || d.correctIndex > 1)) {
    problems.push('Choose True or False as the correct answer.')
  }
  return problems
}

export function toFormData(examId: string, d: Draft, sortOrder: number): FormData {
  const fd = new FormData()
  fd.set('examId', examId)
  if (d.id) fd.set('questionId', d.id)
  fd.set('questionType', d.questionType)
  fd.set('prompt', d.prompt.trim())
  fd.set('points', d.points)
  fd.set('sortOrder', String(sortOrder))
  if (d.questionType === 'multiple_choice') {
    // Drop empty choices but keep the correct one pointing at the same text.
    const kept = d.options.map((label, index) => ({ label: label.trim(), index })).filter((o) => o.label)
    for (const o of kept) fd.append('optionLabel', o.label)
    fd.set('correctOptionIndex', String(kept.findIndex((o) => o.index === d.correctIndex)))
  } else if (d.questionType === 'true_false') {
    fd.set('correctOptionIndex', String(d.correctIndex))
  } else {
    fd.set('expectedAnswer', d.expectedAnswer.trim())
  }
  return fd
}

