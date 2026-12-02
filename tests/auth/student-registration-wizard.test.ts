import { readFileSync } from "node:fs"
import { join } from "node:path"

import { describe, expect, it } from "vitest"

const ROOT = join(__dirname, "..", "..")

function source(path: string): string {
  return readFileSync(join(ROOT, path), "utf8")
}

describe("student registration wizard guards", () => {
  const wizard = source("components/admin/students/registration/registration-wizard.tsx")

  it("does not merge the blank new-draft form over what the admin typed", () => {
    // Merging result.form wiped step 1 on screen, and the next whole-form save erased it in the DB.
    expect(wizard).not.toMatch(/\.\.\.result\.form/)
  })

  it("flags every invalid field instead of only the first message", () => {
    expect(wizard).toMatch(/showIssues\(issues\)/)
    expect(wizard).toMatch(/aria-invalid=\{invalid\("firstName"\)\}/)
  })

  it("keeps the upload limit consistent between client, server and Next config", () => {
    const storage = source("lib/admin/student-registration/storage.ts")
    const config = source("next.config.mjs")
    expect(storage).toMatch(/const MAX_BYTES = 4 \* 1024 \* 1024/)
    expect(wizard).toMatch(/const MAX_UPLOAD_BYTES = 4 \* 1024 \* 1024/)
    // Server Actions default to 1mb; uploads need headroom above 4 MB for multipart overhead.
    expect(config).toMatch(/bodySizeLimit:\s*"5mb"/)
  })
})
