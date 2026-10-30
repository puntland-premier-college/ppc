/**
 * Static contract checks for Assignment V1 Storage RLS hardening migration.
 */

import { readFileSync } from "node:fs"
import { join } from "node:path"
import { describe, expect, it } from "vitest"

const ROOT = join(__dirname, "../..")
const HARDENING = join(
  ROOT,
  "supabase/migrations/20261030081000_assignment_v1_storage_rls_hardening.sql",
)
const ORIGINAL = join(
  ROOT,
  "supabase/migrations/20261030080000_assignment_v1_storage_rls.sql",
)

describe("Assignment V1 storage RLS hardening migration (static)", () => {
  const sql = readFileSync(HARDENING, "utf8")
  const original = readFileSync(ORIGINAL, "utf8")

  it("adds try_parse_uuid with fixed search_path and no anon execute", () => {
    expect(sql).toMatch(/create\s+or\s+replace\s+function\s+public\.try_parse_uuid\s*\(\s*p_value\s+text\s*\)/i)
    expect(sql).toMatch(/set\s+search_path\s+to\s+public\s*,\s*pg_temp/i)
    expect(sql).toMatch(/revoke\s+all\s+on\s+function\s+public\.try_parse_uuid\(text\)\s+from\s+anon/i)
    expect(sql).toMatch(
      /grant\s+execute\s+on\s+function\s+public\.try_parse_uuid\(text\)\s+to\s+authenticated\s*,\s*service_role/i,
    )
  })

  it("replaces unsafe ::uuid casts in hardened policies with try_parse_uuid", () => {
    expect(sql).toMatch(/try_parse_uuid\(\(storage\.foldername\(name\)\)\[3\]\)/)
    expect(sql).toMatch(/try_parse_uuid\(\(storage\.foldername\(name\)\)\[4\]\)/)
    // Hardened attachment/submission policies must not use raw ::uuid on folder segments.
    const policyBodies = sql.split(/create policy asg_storage_/i).slice(1)
    expect(policyBodies.length).toBeGreaterThan(0)
    for (const body of policyBodies) {
      expect(body).not.toMatch(/foldername\(name\)\)\[\d+\]\)::uuid/)
    }
  })

  it("attachment SELECT requires matching assignment_attachments.storage_path", () => {
    expect(sql).toMatch(
      /asg_storage_attachments_select_instructor[\s\S]*assignment_attachments\s+aa[\s\S]*aa\.storage_path\s*=\s*name/,
    )
    expect(sql).toMatch(
      /asg_storage_attachments_select_student[\s\S]*assignment_attachments\s+aa[\s\S]*aa\.storage_path\s*=\s*name/,
    )
    expect(sql).toMatch(
      /asg_storage_attachments_select_student[\s\S]*a\.status\s*=\s*'published'[\s\S]*student_enrolled_in_offering/,
    )
  })

  it("submission SELECT requires matching submission_files.storage_path", () => {
    expect(sql).toMatch(
      /asg_storage_submissions_select_student[\s\S]*submission_files\s+sf[\s\S]*sf\.storage_path\s*=\s*name/,
    )
    expect(sql).toMatch(
      /asg_storage_submissions_select_instructor[\s\S]*submission_files\s+sf[\s\S]*sf\.storage_path\s*=\s*name/,
    )
  })

  it("submission student ops bind path studentId to submissions.student_id and auth.uid()", () => {
    expect(sql).toMatch(
      /asg_storage_submissions_insert_student[\s\S]*s\.student_id\s*=\s*public\.try_parse_uuid\(\(storage\.foldername\(name\)\)\[4\]\)[\s\S]*s\.student_id\s*=\s*auth\.uid\(\)/,
    )
    expect(sql).toMatch(
      /asg_storage_submissions_select_student[\s\S]*s\.student_id\s*=\s*public\.try_parse_uuid\(\(storage\.foldername\(name\)\)\[4\]\)[\s\S]*s\.student_id\s*=\s*auth\.uid\(\)/,
    )
    expect(sql).toMatch(
      /asg_storage_submissions_delete_student[\s\S]*s\.student_id\s*=\s*public\.try_parse_uuid\(\(storage\.foldername\(name\)\)\[4\]\)[\s\S]*s\.student_id\s*=\s*auth\.uid\(\)/,
    )
  })

  it("instructor submission SELECT still requires manage offering", () => {
    expect(sql).toMatch(
      /asg_storage_submissions_select_instructor[\s\S]*instructor_can_manage_offering/,
    )
    expect(sql).not.toMatch(/asg_storage_submissions_delete_instructor/)
  })

  it("keeps ppc-storage private and does not create buckets", () => {
    expect(sql).toMatch(/bucket_id\s*=\s*'ppc-storage'/)
    expect(sql).not.toMatch(/insert\s+into\s+storage\.buckets/i)
    expect(sql).toMatch(/public\s*=\s*false/)
  })

  it("leaves the prepared 80000 migration file intact as historical prep", () => {
    expect(original).toMatch(/asg_storage_attachments_insert_instructor/)
    expect(original.length).toBeGreaterThan(1000)
  })
})
