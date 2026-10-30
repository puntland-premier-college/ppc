/**
 * Static contract checks for Exams V1 Stage 1 RPC migration.
 */

import { readFileSync } from "node:fs"
import { join } from "node:path"
import { describe, expect, it } from "vitest"

const ROOT = join(__dirname, "../..")
const FNS = join(
  ROOT,
  "supabase/migrations/20261030100010_exams_v1_functions.sql",
)

describe("Exams V1 functions migration contract (static)", () => {
  const sql = readFileSync(FNS, "utf8")

  it("defines the core CBT RPCs as SECURITY DEFINER with fixed search_path", () => {
    for (const name of [
      "start_or_resume_exam_attempt",
      "save_exam_answer",
      "submit_exam_attempt",
      "grade_exam_answer",
      "finalize_exam_attempt",
    ]) {
      expect(sql).toMatch(new RegExp(`create\\s+or\\s+replace\\s+function\\s+public\\.${name}`, "i"))
      expect(sql).toMatch(
        new RegExp(
          `${name}[\\s\\S]*?security\\s+definer[\\s\\S]*?set\\s+search_path\\s+to\\s+public\\s*,\\s*pg_temp`,
          "i",
        ),
      )
    }
  })

  it("revokes anon execute and grants authenticated execute on student/instructor RPCs", () => {
    expect(sql).toMatch(
      /revoke\s+all\s+on\s+function\s+public\.start_or_resume_exam_attempt\(uuid\)\s+from\s+anon/i,
    )
    expect(sql).toMatch(
      /grant\s+execute\s+on\s+function\s+public\.start_or_resume_exam_attempt\(uuid\)\s+to\s+authenticated/i,
    )
    expect(sql).toMatch(
      /grant\s+execute\s+on\s+function\s+public\.save_exam_answer\(uuid,\s*uuid,\s*uuid,\s*text\)\s+to\s+authenticated/i,
    )
    expect(sql).toMatch(
      /grant\s+execute\s+on\s+function\s+public\.submit_exam_attempt\(uuid\)\s+to\s+authenticated/i,
    )
    expect(sql).toMatch(
      /grant\s+execute\s+on\s+function\s+public\.grade_exam_answer\(uuid,\s*numeric,\s*text\)\s+to\s+authenticated/i,
    )
    expect(sql).toMatch(
      /grant\s+execute\s+on\s+function\s+public\.finalize_exam_attempt\(uuid,\s*boolean\)\s+to\s+authenticated/i,
    )
  })

  it("uses advisory lock and unique_violation handling for concurrent starts", () => {
    expect(sql).toMatch(/pg_advisory_xact_lock/i)
    expect(sql).toMatch(/unique_violation/i)
  })

  it("sets server-side started_at and expires_at from duration_minutes", () => {
    expect(sql).toMatch(/expires_at/i)
    expect(sql).toMatch(/make_interval\(\s*mins\s*=>\s*v_duration\s*\)/i)
    expect(sql).toMatch(/duration_minutes/i)
  })

  it("auto-grades multiple_choice and true_false only", () => {
    expect(sql).toMatch(/auto_grade_objective_answers/i)
    expect(sql).toMatch(/multiple_choice['"]?\s*,\s*['"]?true_false/i)
    expect(sql).toMatch(/short_answer['"]?\s*,\s*['"]?essay/i)
  })

  it("prevents restarting submitted or expired attempts", () => {
    expect(sql).toMatch(/cannot be restarted/i)
  })

  it("finalizes into existing exam_results with enrollment-compatible upsert", () => {
    expect(sql).toMatch(/insert\s+into\s+public\.exam_results/i)
    expect(sql).toMatch(/on\s+conflict\s*\(\s*exam_id\s*,\s*student_id\s*\)/i)
  })

  it("does not return answer keys from student-facing RPCs", () => {
    const studentRpcBodies = [
      extractFunctionBody(sql, "start_or_resume_exam_attempt"),
      extractFunctionBody(sql, "save_exam_answer"),
      extractFunctionBody(sql, "submit_exam_attempt"),
    ]
    for (const body of studentRpcBodies) {
      expect(body).not.toMatch(/exam_answer_keys/i)
      expect(body.toLowerCase()).not.toMatch(/correct_option_id/)
    }
  })
})

function extractFunctionBody(sql: string, name: string): string {
  const re = new RegExp(
    `create\\s+or\\s+replace\\s+function\\s+public\\.${name}[\\s\\S]*?as\\s+\\$\\$([\\s\\S]*?)\\$\\$`,
    "i",
  )
  const match = sql.match(re)
  if (!match?.[1]) {
    throw new Error(`Could not extract function body for ${name}`)
  }
  return match[1]
}

