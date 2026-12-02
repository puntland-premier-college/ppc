import { describe, expect, it } from "vitest"

import { blankDraft, draftFrom, draftProblems, toFormData } from "@/lib/exams/question-draft"

describe("exam builder drafts", () => {
  it("drops empty choices and keeps the correct answer pointing at the same text", () => {
    const draft = {
      ...blankDraft("multiple_choice"),
      prompt: "Brain of the computer?",
      options: ["Hard disk", "", "CPU", "  "],
      correctIndex: 2,
    }
    const fd = toFormData("exam-1", draft, 3)
    expect(fd.getAll("optionLabel")).toEqual(["Hard disk", "CPU"])
    expect(fd.get("correctOptionIndex")).toBe("1")
    expect(fd.get("sortOrder")).toBe("3")
    expect(fd.get("questionId")).toBeNull()
  })

  it("flags a multiple choice question with no correct answer or too few choices", () => {
    const draft = { ...blankDraft("multiple_choice"), prompt: "Q", options: ["Only one", "", "", ""] }
    expect(draftProblems(draft)).toEqual(["Add at least two answer choices.", "Mark the correct answer."])
  })

  it("does not accept an empty choice as the correct answer", () => {
    const draft = { ...blankDraft("multiple_choice"), prompt: "Q", options: ["A", "B", ""], correctIndex: 2 }
    expect(draftProblems(draft)).toContain("Mark the correct answer.")
  })

  it("requires True or False to be chosen and sends its index", () => {
    const tf = { ...blankDraft("true_false"), prompt: "RAM is volatile." }
    expect(draftProblems(tf)).toContain("Choose True or False as the correct answer.")
    expect(toFormData("e", { ...tf, correctIndex: 1 }, 0).get("correctOptionIndex")).toBe("1")
  })

  it("sends the marking guide only for written questions", () => {
    const essay = { ...blankDraft("essay"), prompt: "Discuss.", expectedAnswer: "  2 marks: definition  " }
    const fd = toFormData("e", essay, 0)
    expect(fd.get("expectedAnswer")).toBe("2 marks: definition")
    expect(fd.getAll("optionLabel")).toEqual([])
    expect(draftProblems(essay)).toEqual([])
  })

  it("defaults marks by type and rejects zero marks", () => {
    expect(blankDraft("essay").points).toBe("5")
    expect(blankDraft("multiple_choice").points).toBe("1")
    expect(draftProblems({ ...blankDraft("short_answer"), prompt: "Q", points: "0" })).toEqual(["Marks must be more than 0."])
  })

  it("loads a saved question for editing with its correct choice selected", () => {
    const draft = draftFrom({
      id: "q1",
      questionType: "multiple_choice",
      prompt: "Brain?",
      points: 2,
      sortOrder: 0,
      options: [
        { id: "o1", label: "Disk", sortOrder: 0 },
        { id: "o2", label: "CPU", sortOrder: 1 },
      ],
      correctOptionId: "o2",
      expectedAnswer: null,
    } as never)
    expect(draft).toMatchObject({ id: "q1", options: ["Disk", "CPU"], correctIndex: 1, points: "2" })
  })
})
