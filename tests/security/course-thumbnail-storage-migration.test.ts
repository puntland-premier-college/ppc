/**
 * Static contract checks for course thumbnail storage RLS in
 * 20261127130000_courses_catalog_fields_and_thumbnails.sql.
 */

import { readFileSync } from "node:fs"
import { join } from "node:path"
import { describe, expect, it } from "vitest"

const ROOT = join(__dirname, "../..")
const MIGRATION = join(
  ROOT,
  "supabase/migrations/20261127130000_courses_catalog_fields_and_thumbnails.sql",
)

describe("course thumbnail storage migration (static)", () => {
  const sql = readFileSync(MIGRATION, "utf8")

  it("keeps ppc-storage private and does not create buckets", () => {
    expect(sql).toMatch(/bucket_id\s*=\s*'ppc-storage'/)
    expect(sql).toMatch(
      /update\s+storage\.buckets[\s\S]*public\s*=\s*false[\s\S]*ppc-storage/i,
    )
    expect(sql).not.toMatch(/insert\s+into\s+storage\.buckets/i)
  })

  it("validates course UUID from courses/{id}/thumbnail/... before course lookup", () => {
    expect(sql).toMatch(
      /create\s+or\s+replace\s+function\s+public\.course_thumbnail_path_course_id\s*\(\s*p_object_name\s+text\s*\)/i,
    )
    expect(sql).toMatch(/try_parse_uuid\(\(storage\.foldername\(p_object_name\)\)\[2\]\)/)
    expect(sql).toMatch(
      /\(storage\.foldername\(p_object_name\)\)\[1\]\s+is\s+distinct\s+from\s+'courses'/,
    )
    expect(sql).toMatch(
      /\(storage\.foldername\(p_object_name\)\)\[3\]\s+is\s+distinct\s+from\s+'thumbnail'/,
    )
    expect(sql).toMatch(
      /revoke\s+all\s+on\s+function\s+public\.course_thumbnail_path_course_id\(text\)\s+from\s+anon/i,
    )
  })

  it("restricts learner SELECT to active courses via SECURITY DEFINER helper", () => {
    expect(sql).toMatch(
      /create\s+or\s+replace\s+function\s+public\.course_is_active_for_thumbnail\s*\(\s*p_course_id\s+uuid\s*\)/i,
    )
    expect(sql).toMatch(/security\s+definer/i)
    expect(sql).toMatch(/c\.status\s*=\s*'active'/)
    expect(sql).toMatch(
      /revoke\s+all\s+on\s+function\s+public\.course_is_active_for_thumbnail\(uuid\)\s+from\s+anon/i,
    )
  })

  it("grants admin SELECT/INSERT/UPDATE/DELETE on validated course thumbnail paths", () => {
    for (const name of [
      "courses_storage_thumbnails_select_admin",
      "courses_storage_thumbnails_insert_admin",
      "courses_storage_thumbnails_update_admin",
      "courses_storage_thumbnails_delete_admin",
    ]) {
      expect(sql).toMatch(new RegExp(`create policy ${name}`, "i"))
    }
    expect(sql).toMatch(
      /courses_storage_thumbnails_select_admin[\s\S]*is_admin\(\)[\s\S]*course_thumbnail_path_course_id\(name\)\s+is\s+not\s+null/,
    )
    expect(sql).toMatch(
      /courses_storage_thumbnails_insert_admin[\s\S]*is_admin\(\)[\s\S]*course_thumbnail_path_course_id\(name\)\s+is\s+not\s+null/,
    )
    expect(sql).toMatch(
      /courses_storage_thumbnails_update_admin[\s\S]*is_admin\(\)[\s\S]*with check/,
    )
    expect(sql).toMatch(
      /courses_storage_thumbnails_delete_admin[\s\S]*is_admin\(\)/,
    )
  })

  it("allows authenticated student/instructor SELECT of active course thumbnails only", () => {
    expect(sql).toMatch(/create policy courses_storage_thumbnails_select_learner/i)
    expect(sql).toMatch(
      /courses_storage_thumbnails_select_learner[\s\S]*\(public\.is_student\(\)\s+or\s+public\.is_instructor\(\)\)/,
    )
    expect(sql).toMatch(
      /courses_storage_thumbnails_select_learner[\s\S]*course_is_active_for_thumbnail\(\s*public\.course_thumbnail_path_course_id\(name\)\s*\)/,
    )
    expect(sql).toMatch(
      /courses_storage_thumbnails_select_learner[\s\S]*for select[\s\S]*to authenticated/,
    )
  })

  it("does not grant student/instructor write or anon storage access", () => {
    expect(sql).not.toMatch(
      /create policy courses_storage_thumbnails_(insert|update|delete)_learner/i,
    )
    expect(sql).not.toMatch(
      /create policy courses_storage_thumbnails_\w+\s+on storage\.objects[\s\S]*to anon/i,
    )
    expect(sql).not.toMatch(
      /courses_storage_thumbnails_select_learner[\s\S]*for (insert|update|delete)/i,
    )
  })

  it("scopes policies to course thumbnail paths and does not widen assignment SELECT", () => {
    expect(sql).not.toMatch(/name\s+like\s+'%'/)
    expect(sql).not.toMatch(/foldername\(name\)\)\[1\]\s*=\s*'assignments'/)
    expect(sql).not.toMatch(/asg_storage_/)
    expect(sql).not.toMatch(/drop policy if exists asg_storage_/i)
    // Learner/admin policies must call the path helper (not a bare prefix LIKE).
    const policyChunks = sql.split(/create policy courses_storage_thumbnails_/i).slice(1)
    expect(policyChunks.length).toBe(5)
    for (const chunk of policyChunks) {
      expect(chunk).toMatch(/course_thumbnail_path_course_id\(name\)\s+is\s+not\s+null/)
      expect(chunk).not.toMatch(/name\s+like\s+'courses\/%'/)
    }
  })

  it("preserves catalog columns, constraints, and grants", () => {
    expect(sql).toMatch(/add column if not exists short_description/)
    expect(sql).toMatch(/add column if not exists thumbnail_path/)
    expect(sql).toMatch(/add column if not exists level/)
    expect(sql).toMatch(/add column if not exists course_type/)
    expect(sql).toMatch(/add column if not exists language/)
    expect(sql).toMatch(/add column if not exists duration_weeks/)
    expect(sql).toMatch(/grant insert \([\s\S]*thumbnail_path[\s\S]*\) on table public\.courses/)
    expect(sql).toMatch(/grant update \([\s\S]*thumbnail_path[\s\S]*\) on table public\.courses/)
    expect(sql).not.toMatch(/drop column/i)
    expect(sql).not.toMatch(/alter table public\.courses[\s\S]*add column program_id/i)
  })
})
