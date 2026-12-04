/**
 * Exam question import: turns plain text (typed, pasted from Word, or read from a
 * .txt/.docx file) into builder drafts. Pure, so it runs in the browser for the
 * live preview and on the server before saving.
 *
 * Format (one question per numbered block; every line after the question is optional):
 *
 *   1. Which part of the computer is called the brain?
 *   A. Hard disk
 *   B. CPU
 *   C. Monitor
 *   Answer: B
 *   Marks: 1
 *
 *   2. HTTP is a stateless protocol.
 *   Answer: True
 *
 *   3. What does TCP stand for?
 *   Answer: Transmission Control Protocol
 *
 *   4. Discuss the advantages of cloud computing.
 *   Type: Essay
 *   Answer: 2 marks definition, 3 marks advantages
 *   Marks: 5
 *
 * - Choices A–H make a multiple choice question. The correct one is given by
 *   "Answer: B", by the choice text, or by a * after the choice.
 * - No choices and "Answer: True/False" makes a True/False question.
 * - Other questions are direct (short answer) questions, or essays with "Type: Essay".
 *   Their "Answer:" is the model answer / marking guide, seen only by the instructor.
 */

import { blankDraft, draftProblems, type Draft } from "@/lib/exams/question-draft"
import type { ExamQuestionType } from "@/types/exam-cbt"

export const MAX_IMPORT_QUESTIONS = 200
const MAX_CHOICES = 8
const LETTERS = "ABCDEFGH"

export type ImportedQuestion = {
  /** 1-based position in the imported text. */
  number: number
  /** Line in the source text where the question starts (1-based). */
  line: number
  draft: Draft
  problems: string[]
}

export type ImportResult = {
  questions: ImportedQuestion[]
  /** Problems with the text as a whole (e.g. too many questions). */
  problems: string[]
}

export const IMPORT_TEMPLATE = `1. Which part of the computer is called the brain?
A. Hard disk
B. CPU
C. Monitor
D. Keyboard
Answer: B
Marks: 1

2. HTTP is a stateless protocol.
Answer: True
Marks: 1

3. What does TCP stand for?
Answer: Transmission Control Protocol
Marks: 2

4. Discuss the advantages and disadvantages of cloud computing for small businesses.
Type: Essay
Answer: 2 marks definition, 2 marks advantages, 1 mark example
Marks: 5
`

const QUESTION_START = /^\s*(?:q(?:uestion)?\.?\s*|su'?aal(?:da)?\s*)?(\d{1,3})\s*[.):\-]\s*(.*)$/i
const CHOICE = /^\s*\(?([a-h])\s*[.)\]:-]\s*(.*)$/i
const ANSWER = /^\s*(?:correct\s+answer|answer|ans|key|jawaab(?:ta)?(?:\s+saxda)?)\s*[:=\-]\s*(.*)$/i
const MARKS = /^\s*(?:marks?|points?|score|dhibco(?:ooyin)?|darajo)\s*[:=\-]\s*(.*)$/i
const TYPE = /^\s*(?:type|question\s+type|nooca)\s*[:=\-]\s*(.*)$/i

const TRUE_WORDS = new Set(["true", "t", "sax", "run", "yes", "haa"])
const FALSE_WORDS = new Set(["false", "f", "khalad", "been", "no", "maya"])

function parseType(value: string): ExamQuestionType | null {
  const v = value.trim().toLowerCase().replace(/[\s_-]+/g, " ")
  if (!v) return null
  if (/^(mcq|multiple( choice)?|choice|doorasho)/.test(v)) return "multiple_choice"
  if (/^(tf|t ?\/ ?f|true ?\/? ?false|true or false|sax ?\/? ?khalad)/.test(v)) return "true_false"
  if (/^(essay|long|qormo|maqaal)/.test(v)) return "essay"
  if (/^(short|direct|written|fill|toos)/.test(v)) return "short_answer"
  return null
}

function trueFalseIndex(value: string): number {
  const v = value.trim().toLowerCase().replace(/[.!]$/, "")
  if (TRUE_WORDS.has(v)) return 0
  if (FALSE_WORDS.has(v)) return 1
  return -1
}

function cleanChoice(text: string): { label: string; marked: boolean } {
  let label = text.trim()
  let marked = false
  const star = /\s*(\*|\(correct\)|\[correct\]|✓|✔)\s*$/i
  if (star.test(label)) {
    marked = true
    label = label.replace(star, "").trim()
  }
  return { label, marked }
}

type Block = { line: number; lines: string[] }

/** Split the text into question blocks: by numbers when present, else by blank lines. */
function splitBlocks(text: string): Block[] {
  const lines = text.replace(/\r\n?/g, "\n").replace(/ /g, " ").split("\n")
  const numbered = lines.some((l) => QUESTION_START.test(l) && !CHOICE.test(l))
  const blocks: Block[] = []
  let current: Block | null = null
  let lastNumber = 0

  lines.forEach((raw, index) => {
    const line = raw.replace(/\t/g, " ").trimEnd()
    const isBlank = !line.trim()
    let starts = !isBlank && !current
    if (numbered) {
      // A numbered line starts the next question only when its number goes up, so a
      // numbered marking guide ("1. definition…") under question 4 stays part of it.
      const m = QUESTION_START.exec(line)
      starts = Boolean(m && !CHOICE.test(line) && Number(m[1]) > lastNumber)
      if (starts) lastNumber = Number(m![1])
    }
    if (starts) {
      current = { line: index + 1, lines: [line] }
      blocks.push(current)
      return
    }
    if (isBlank) {
      if (!numbered) current = null
      else if (current) current.lines.push("")
      return
    }
    if (current) current.lines.push(line)
    else if (numbered) {
      // Text before the first numbered question (a title, instructions): ignored.
    }
  })
  return blocks
}

function parseBlock(block: Block, number: number, numbered: boolean): ImportedQuestion {
  const issues: string[] = []
  const first = block.lines[0]
  const head = numbered ? (QUESTION_START.exec(first)?.[2] ?? first) : first
  const promptLines: string[] = [head]
  const choices: Array<{ label: string; marked: boolean }> = []
  let answer: string | null = null
  let answerLines: string[] = []
  let marks: string | null = null
  let type: ExamQuestionType | null = null
  let section: "prompt" | "choices" | "answer" = "prompt"

  for (const line of block.lines.slice(1)) {
    const a = ANSWER.exec(line)
    const m = MARKS.exec(line)
    const t = TYPE.exec(line)
    const c = CHOICE.exec(line)
    if (a) {
      answer = a[1].trim()
      answerLines = answer ? [answer] : []
      section = "answer"
    } else if (m) {
      marks = m[1].trim()
    } else if (t) {
      type = parseType(t[1])
      if (!type) issues.push(`Unknown type "${t[1].trim()}". Use Multiple choice, True/False, Direct or Essay.`)
    } else if (c && section !== "answer" && LETTERS.indexOf(c[1].toUpperCase()) === choices.length) {
      // Only accept choices in order (A, B, C…) so a prompt line like "a) list…" in an essay stays text.
      choices.push(cleanChoice(c[2]))
      section = "choices"
    } else if (section === "answer") {
      answerLines.push(line)
    } else if (section === "choices" && choices.length && line.trim()) {
      // A wrapped choice continues on the next line.
      choices[choices.length - 1].label += ` ${line.trim()}`
    } else {
      promptLines.push(line)
    }
  }

  const prompt = promptLines.join("\n").replace(/\n{3,}/g, "\n\n").trim()
  const answerText = answerLines.join("\n").trim()

  // Decide the type.
  let questionType: ExamQuestionType
  if (type) questionType = type
  else if (choices.length) questionType = "multiple_choice"
  else if (answer !== null && trueFalseIndex(answer) >= 0) questionType = "true_false"
  else questionType = "short_answer"

  const draft = blankDraft(questionType)
  draft.prompt = prompt

  if (questionType === "multiple_choice") {
    if (choices.length > MAX_CHOICES) issues.push(`At most ${MAX_CHOICES} choices (A–H).`)
    draft.options = choices.slice(0, MAX_CHOICES).map((c) => c.label)
    let correct = -1
    if (answer) {
      const letter = /^\(?([a-h])\)?[.)]?$/i.exec(answer.trim())
      if (letter) {
        correct = LETTERS.indexOf(letter[1].toUpperCase())
        if (correct >= draft.options.length) {
          issues.push(`Answer ${letter[1].toUpperCase()} is not one of the choices.`)
          correct = -1
        }
      } else {
        correct = draft.options.findIndex((o) => o.trim().toLowerCase() === answer!.trim().toLowerCase())
        if (correct < 0) issues.push(`Answer "${answer}" does not match any choice.`)
      }
    } else {
      const starred = choices.map((c, i) => (c.marked ? i : -1)).filter((i) => i >= 0)
      if (starred.length > 1) issues.push("Only one choice can be marked correct.")
      else correct = starred[0] ?? -1
    }
    draft.correctIndex = correct
  } else if (questionType === "true_false") {
    draft.correctIndex = answer === null ? -1 : trueFalseIndex(answer)
    if (answer !== null && draft.correctIndex < 0) issues.push(`Answer "${answer}" must be True or False.`)
  } else {
    if (choices.length) issues.push(`A ${questionType === "essay" ? "essay" : "direct"} question cannot have choices.`)
    draft.expectedAnswer = answerText
  }

  if (marks !== null) {
    const n = Number(marks.replace(",", "."))
    if (!(n > 0)) issues.push(`Marks "${marks}" must be a number above 0.`)
    else draft.points = String(Math.round(n * 2) / 2)
  }

  const problems = [...issues]
  for (const p of draftProblems(draft)) {
    if (p === "Mark the correct answer." && questionType === "multiple_choice" && !answer) {
      problems.push('Add the correct answer, e.g. "Answer: B".')
    } else if (p === "Choose True or False as the correct answer.") {
      if (!problems.some((x) => x.includes("True or False"))) problems.push('Add "Answer: True" or "Answer: False".')
    } else if (!(p === "Mark the correct answer." && problems.some((x) => x.startsWith("Answer")))) {
      problems.push(p)
    }
  }

  return { number, line: block.line, draft, problems }
}

export function parseQuestionImport(text: string): ImportResult {
  const blocks = splitBlocks(text)
  const numbered = text.replace(/\r\n?/g, "\n").split("\n").some((l) => QUESTION_START.test(l) && !CHOICE.test(l))
  const questions = blocks.map((b, i) => parseBlock(b, i + 1, numbered))
  const problems: string[] = []
  if (questions.length > MAX_IMPORT_QUESTIONS) {
    problems.push(`At most ${MAX_IMPORT_QUESTIONS} questions can be imported at once.`)
  }
  return { questions, problems }
}


// ---------------------------------------------------------------------------
// Word (.docx) support
// ---------------------------------------------------------------------------

type HtmlNode = { tag: string; children: HtmlNode[] } | { text: string }

const ENTITIES: Record<string, string> = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " ", "#39": "'" }

/** Tiny parser for the simple HTML mammoth produces (p, h1-6, ol, ul, li, table, inline tags). */
function parseSimpleHtml(html: string): HtmlNode[] {
  const root: { tag: string; children: HtmlNode[] } = { tag: "root", children: [] }
  const stack = [root]
  const tokens = html.match(/<\/?[a-zA-Z0-9]+[^>]*>|[^<]+/g) ?? []
  for (const token of tokens) {
    const tag = /^<(\/?)([a-zA-Z0-9]+)[^>]*?(\/?)>$/.exec(token)
    if (!tag) {
      const text = token.replace(/&(#?\w+);/g, (m, e: string) =>
        ENTITIES[e] ?? (e.startsWith("#") ? String.fromCharCode(Number(e.slice(1).replace(/^x/, "0x"))) : m),
      )
      stack[stack.length - 1].children.push({ text })
      continue
    }
    const name = tag[2].toLowerCase()
    if (name === "br") {
      stack[stack.length - 1].children.push({ text: "\n" })
    } else if (tag[1]) {
      const at = stack.map((n) => n.tag).lastIndexOf(name)
      if (at > 0) stack.length = at
    } else if (!tag[3] && name !== "img") {
      const node = { tag: name, children: [] as HtmlNode[] }
      stack[stack.length - 1].children.push(node)
      stack.push(node)
    }
  }
  return root.children
}

const isList = (n: HtmlNode): n is { tag: string; children: HtmlNode[] } => "tag" in n && (n.tag === "ol" || n.tag === "ul")
const textOf = (n: HtmlNode): string =>
  "text" in n ? n.text : n.children.map((c) => (isList(c) ? "" : textOf(c))).join(n.tag === "p" ? "" : "")
const clean = (s: string) => s.replace(/[ \t ]+/g, " ").replace(/ *\n */g, "\n").trim()

/**
 * Word HTML (from mammoth) → import text. Word's automatic numbering is not part of the
 * text, so lists are rebuilt: list items become "1." questions and nested items "A." choices.
 * A flat list right after a question line holds that question's choices.
 */
export function wordHtmlToImportText(html: string): string {
  const out: string[] = []
  let questionNo = 0

  const pushQuestion = (text: string) => {
    if (out.length && out[out.length - 1] !== "") out.push("")
    if (QUESTION_START.test(text)) {
      questionNo = Number(QUESTION_START.exec(text)![1])
      out.push(text)
    } else {
      questionNo += 1
      out.push(`${questionNo}. ${text}`)
    }
  }

  function walkList(list: { children: HtmlNode[] }, asChoices: boolean) {
    let choiceNo = 0
    for (const li of list.children) {
      if (!("tag" in li) || li.tag !== "li") continue
      const own = clean(textOf(li))
      if (own) {
        if (asChoices) {
          out.push(CHOICE.test(own) ? own : `${LETTERS[Math.min(choiceNo, 7)]}. ${own}`)
          choiceNo += 1
        } else {
          pushQuestion(own)
        }
      }
      for (const nested of li.children.filter(isList)) walkList(nested, true)
    }
  }

  for (const node of parseSimpleHtml(html)) {
    if (isList(node)) {
      const last = out[out.length - 1] ?? ""
      const isField = ANSWER.test(last) || MARKS.test(last) || TYPE.test(last)
      const flat = !node.children.some((li) => "tag" in li && li.children.some(isList))
      walkList(node, flat && last !== "" && !isField)
    } else if ("tag" in node && node.tag === "table") {
      const rows: string[] = []
      const collect = (n: HtmlNode) => {
        if (!("tag" in n)) return
        if (n.tag === "tr") rows.push(n.children.map((c) => clean(textOf(c))).filter(Boolean).join(" "))
        else n.children.forEach(collect)
      }
      collect(node)
      out.push(...rows.filter(Boolean))
    } else {
      const t = clean(textOf(node))
      if (t) {
        if (QUESTION_START.test(t)) questionNo = Number(QUESTION_START.exec(t)![1])
        out.push(t)
      } else if (out.length && out[out.length - 1] !== "") out.push("")
    }
  }
  return out.join("\n").replace(/\n{3,}/g, "\n\n").trim()
}
