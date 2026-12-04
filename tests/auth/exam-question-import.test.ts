import { describe, expect, it } from "vitest"

import { IMPORT_TEMPLATE, parseQuestionImport, wordHtmlToImportText } from "@/lib/exams/question-import"

describe("exam question import", () => {
  it("reads the template: multiple choice, true/false, direct and essay", () => {
    const { questions, problems } = parseQuestionImport(IMPORT_TEMPLATE)
    expect(problems).toEqual([])
    expect(questions.map((q) => q.draft.questionType)).toEqual(["multiple_choice", "true_false", "short_answer", "essay"])
    expect(questions.every((q) => q.problems.length === 0)).toBe(true)

    const [mc, tf, short, essay] = questions.map((q) => q.draft)
    expect(mc.prompt).toBe("Which part of the computer is called the brain?")
    expect(mc.options).toEqual(["Hard disk", "CPU", "Monitor", "Keyboard"])
    expect(mc.correctIndex).toBe(1)
    expect(mc.points).toBe("1")
    expect(tf.correctIndex).toBe(0)
    expect(short.expectedAnswer).toBe("Transmission Control Protocol")
    expect(short.points).toBe("2")
    expect(essay.points).toBe("5")
    expect(essay.expectedAnswer).toContain("2 marks definition")
  })

  it("accepts a starred choice, the choice text as answer, and Word-style tabs", () => {
    const text = "1.\tCapital of Somalia?\nA)\tGarowe\nB)\tMogadishu *\n\n2) Largest planet?\na. Mars\nb. Jupiter\nAnswer: jupiter"
    const [a, b] = parseQuestionImport(text).questions
    expect(a.draft.options).toEqual(["Garowe", "Mogadishu"])
    expect(a.draft.correctIndex).toBe(1)
    expect(b.draft.correctIndex).toBe(1)
    expect(a.problems).toEqual([])
    expect(b.problems).toEqual([])
  })

  it("explains what is missing or wrong", () => {
    const text = "1. No answer given\nA. one\nB. two\n\n2. Bad letter\nA. x\nB. y\nAnswer: D\n\n3. The sky is green.\nAnswer: maybe\n\n4. Odd marks\nAnswer: ok\nMarks: zero\n\n5. Weird\nType: puzzle"
    const qs = parseQuestionImport(text).questions
    expect(qs[0].problems).toEqual(['Add the correct answer, e.g. "Answer: B".'])
    expect(qs[1].problems).toEqual(["Answer D is not one of the choices."])
    expect(qs[2].draft.questionType).toBe("short_answer")
    expect(qs[3].problems).toEqual(['Marks "zero" must be a number above 0.'])
    expect(qs[4].problems[0]).toMatch(/Unknown type "puzzle"/)
  })

  it("keeps a numbered marking guide inside its essay question", () => {
    const text = "4. Explain cloud computing.\nType: essay\nAnswer:\n1. definition\n2. two examples\nMarks: 4\n\n5. Next question?\nAnswer: True"
    const qs = parseQuestionImport(text).questions
    expect(qs).toHaveLength(2)
    expect(qs[0].draft.expectedAnswer).toBe("1. definition\n2. two examples")
    expect(qs[0].draft.points).toBe("4")
    expect(qs[1].draft.questionType).toBe("true_false")
  })

  it("splits by blank lines when questions are not numbered and ignores a title before numbers", () => {
    expect(parseQuestionImport("Water boils at 100 C at sea level.\nAnswer: Sax\n\nName one input device.\nAnswer: Keyboard").questions.map((q) => q.draft.questionType)).toEqual([
      "true_false",
      "short_answer",
    ])
    const titled = parseQuestionImport("Midterm exam - DIT101\nAnswer all questions\n\n1. Q one?\nAnswer: False")
    expect(titled.questions).toHaveLength(1)
    expect(titled.questions[0].draft.prompt).toBe("Q one?")
  })

  it("keeps multi-line prompts and wrapped choices", () => {
    const [q] = parseQuestionImport("1. Read the code:\nprint(2 + 3)\nWhat is printed?\nA. 23\nB. 5\nthe number five\nAnswer: B").questions
    expect(q.draft.prompt).toBe("Read the code:\nprint(2 + 3)\nWhat is printed?")
    expect(q.draft.options).toEqual(["23", "5 the number five"])
  })

  it("rebuilds Word automatic numbering from the document's lists", () => {
    const html =
      "<p>Final exam</p>" +
      "<ol><li><p>What is RAM?</p><ol><li>Storage</li><li>Memory</li></ol></li><li>Is HTTP stateless?</li></ol>" +
      "<p>Answer: True</p>"
    const text = wordHtmlToImportText(html)
    expect(text).toContain("1. What is RAM?\nA. Storage\nB. Memory")
    expect(text).toContain("2. Is HTTP stateless?")

    const flat = wordHtmlToImportText("<p>1. Pick one</p><ol><li>Yes</li><li>No</li></ol><p>Answer: A</p>")
    expect(flat).toBe("1. Pick one\nA. Yes\nB. No\nAnswer: A")
    const [q] = parseQuestionImport(flat).questions
    expect(q.problems).toEqual([])
  })
})

describe("importing questions on the server", () => {
  const instructor = async () => ({
    userId: "instructor-id",
    email: "teacher@example.com",
    roles: ["instructor" as const],
    displayName: "Teacher",
    initials: "T",
    mustChangePassword: false,
  })
  const noDatabase = async () => {
    throw new Error("the database must not be touched")
  }
  const form = (fields: Record<string, string>) => {
    const fd = new FormData()
    for (const [k, v] of Object.entries(fields)) fd.set(k, v)
    return fd
  }

  it("rejects students", async () => {
    const { runImportQuestions } = await import("@/lib/exams/mutations")
    const result = await runImportQuestions(form({ examId: "e1", text: IMPORT_TEMPLATE }), {
      loadSession: async () => ({ ...(await instructor()), roles: ["student"] }),
      createSessionClient: noDatabase as never,
    })
    expect(result).toMatchObject({ ok: false, code: "forbidden" })
  })

  it("saves nothing when any question has a problem, and names it", async () => {
    const { runImportQuestions } = await import("@/lib/exams/mutations")
    const text = `${IMPORT_TEMPLATE}\n5. Missing answer\nA. one\nB. two\n`
    const result = await runImportQuestions(form({ examId: "e1", text }), {
      loadSession: instructor,
      createSessionClient: noDatabase as never,
    })
    expect(result).toMatchObject({ ok: false, code: "validation" })
    if (!result.ok) expect(result.message).toBe('Question 5: Add the correct answer, e.g. "Answer: B".')
  })

  it("rejects empty text", async () => {
    const { runImportQuestions } = await import("@/lib/exams/mutations")
    const result = await runImportQuestions(form({ examId: "e1", text: "   " }), {
      loadSession: instructor,
      createSessionClient: noDatabase as never,
    })
    expect(result).toMatchObject({ ok: false, message: "No questions were found in the text." })
  })
})
