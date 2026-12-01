import { readFileSync } from "node:fs"
import { join } from "node:path"
import { describe, expect, it } from "vitest"

import {
  mapCourseLevelLabel,
  mapCourseTypeLabel,
  toDbCourseLevel,
  toDbCourseType,
} from "@/lib/admin/course-catalog-fields"
import { buildCourseThumbnailPath } from "@/lib/admin/course-storage-paths"

const ROOT = join(__dirname, "../..")

describe("course catalog fields", () => {
  it("maps level and type labels", () => {
    expect(mapCourseLevelLabel("year_2")).toBe("Year 2")
    expect(mapCourseTypeLabel("elective")).toBe("Elective")
    expect(toDbCourseLevel("Year 3")).toBe("year_3")
    expect(toDbCourseType("Core")).toBe("core")
    expect(toDbCourseLevel("")).toBeNull()
    expect(toDbCourseType("lab")).toBeUndefined()
  })

  it("builds course thumbnail paths under ppc-storage courses prefix", () => {
    const path = buildCourseThumbnailPath(
      "11111111-1111-4111-8111-111111111111",
      "Cover Photo.PNG",
    )
    expect(path).toMatch(
      /^courses\/11111111-1111-4111-8111-111111111111\/thumbnail\/\d+-Cover-Photo\.PNG$/,
    )
  })

  it("prepares catalog enrichment migration without dropping columns", () => {
    const sql = readFileSync(
      join(
        ROOT,
        "supabase/migrations/20261127130000_courses_catalog_fields_and_thumbnails.sql",
      ),
      "utf8",
    )
    expect(sql).toMatch(/add column if not exists short_description/)
    expect(sql).toMatch(/add column if not exists thumbnail_path/)
    expect(sql).toMatch(/add column if not exists level/)
    expect(sql).toMatch(/add column if not exists course_type/)
    expect(sql).toMatch(/bucket_id = 'ppc-storage'/)
    expect(sql).toMatch(/course_thumbnail_path_course_id/)
    expect(sql).toMatch(/courses_storage_thumbnails_select_learner/)
    expect(sql).not.toMatch(/drop column/i)
    expect(sql).not.toMatch(/alter table public\.courses[\s\S]*add column program_id/i)
  })
})
