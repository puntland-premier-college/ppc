/**
 * Static contract checks for Assignment V1 Storage RLS migration.
 * Always runnable — no JWT / cloud required.
 */

import { readFileSync } from "node:fs"
import { join } from "node:path"
import { describe, expect, it } from "vitest"

const ROOT = join(__dirname, "../..")
const MIGRATION = join(
  ROOT,
  "supabase/migrations/20261030080000_assignment_v1_storage_rls.sql",
)

describe("Assignment V1 storage RLS migration contract (static)", () => {
  const sql = readFileSync(MIGRATION, "utf8")

  it("targets private bucket ppc-storage only (no new buckets)", () => {
    expect(sql).toMatch(/bucket_id\s*=\s*'ppc-storage'/)
    expect(sql).not.toMatch(/insert\s+into\s+storage\.buckets/i)
    expect(sql).toMatch(
      /update\s+storage\.buckets[\s\S]*public\s*=\s*false[\s\S]*ppc-storage/i,
    )
  })

  it("scopes policies to assignments/attachments and assignments/submissions", () => {
    expect(sql).toMatch(/foldername\(name\)\)\[1\]\s*=\s*'assignments'/)
    expect(sql).toMatch(/foldername\(name\)\)\[2\]\s*=\s*'attachments'/)
    expect(sql).toMatch(/foldername\(name\)\)\[2\]\s*=\s*'submissions'/)
  })

  it("uses manage offering for instructor storage + submission_files metadata", () => {
    expect(sql).toMatch(/instructor_can_manage_offering/)
    expect(sql).toMatch(
      /submission_files_select_assigned_instructor[\s\S]*instructor_can_manage_offering/,
    )
    expect(sql).not.toMatch(
      /submission_files_select_assigned_instructor[\s\S]*instructor_can_view_offering/,
    )
  })

  it("students cannot insert assignment attachments in storage policies", () => {
    expect(sql).toMatch(/asg_storage_attachments_insert_instructor/)
    expect(sql).not.toMatch(/asg_storage_attachments_insert_student/)
  })

  it("submission student insert binds path studentId to auth.uid()", () => {
    expect(sql).toMatch(
      /asg_storage_submissions_insert_student[\s\S]*foldername\(name\)\)\[4\]\)::uuid\s*=\s*auth\.uid\(\)/,
    )
  })

  it("does not grant instructor DELETE on submission objects", () => {
    expect(sql).not.toMatch(/asg_storage_submissions_delete_instructor/)
  })
})
