import { describe, expect, it } from "vitest"

import { validateMaterialSources } from "@/lib/learning/content-shared"
import {
  buildMaterialFilePath,
  materialFileDisplayName,
  parseMaterialStorageRef,
  sanitizeMaterialFileName,
  toMaterialStorageRef,
  validateMaterialFile,
} from "@/lib/learning/material-files"

const COURSE = "3f2b8c1e-4a5d-4e6f-8a7b-9c0d1e2f3a4b"
const LESSON = "7a1b2c3d-4e5f-4a6b-9c8d-0e1f2a3b4c5d"

describe("lesson material file uploads", () => {
  it("builds and parses storage refs for a lesson", () => {
    const path = buildMaterialFilePath(COURSE, LESSON, "Week 1 Notes (final).pdf", 1700000000000)
    expect(path).toBe(`learning/${COURSE}/${LESSON}/1700000000000-Week-1-Notes-final.pdf`)
    const ref = toMaterialStorageRef(path)
    expect(parseMaterialStorageRef(ref)).toBe(path)
    expect(materialFileDisplayName(ref)).toBe("Week-1-Notes-final.pdf")
  })

  it("rejects malformed or foreign storage refs", () => {
    expect(parseMaterialStorageRef(`storage:assignments/${COURSE}/${LESSON}/1-a.pdf`)).toBeNull()
    expect(parseMaterialStorageRef(`storage:learning/not-a-uuid/${LESSON}/1-a.pdf`)).toBeNull()
    expect(parseMaterialStorageRef(`storage:learning/${COURSE}/${LESSON}/../1-a.pdf`)).toBeNull()
    expect(parseMaterialStorageRef(`storage:learning/${COURSE}/${LESSON}/1-..pdf`)).toBeNull()
    expect(parseMaterialStorageRef("https://example.com/a.pdf")).toBeNull()
    expect(() => buildMaterialFilePath("x", LESSON, "a.pdf")).toThrow()
  })

  it("accepts only document types up to 50 MB", () => {
    expect(validateMaterialFile({ name: "a.pdf", size: 10, type: "application/pdf" })).toBeNull()
    expect(validateMaterialFile({ name: "a.docx", size: 10, type: "" })).toBeNull()
    expect(validateMaterialFile({ name: "a.exe", size: 10, type: "application/octet-stream" })).toMatch(/Only PDF/)
    expect(validateMaterialFile({ name: "a.pdf", size: 10, type: "image/png" })).toMatch(/does not match/)
    expect(validateMaterialFile({ name: "a.pdf", size: 51 * 1024 * 1024, type: "application/pdf" })).toMatch(/50 MB/)
    expect(validateMaterialFile({ name: "a.pdf", size: 0, type: "application/pdf" })).toMatch(/Choose a file/)
  })

  it("sanitizes file names", () => {
    expect(sanitizeMaterialFileName("C:\\Users\\me\\Casharka 1.PDF")).toBe("Casharka-1.pdf")
    expect(sanitizeMaterialFileName("...")).toBe("file")
  })

  it("lets PDF / document materials save an uploaded file ref", () => {
    const ref = toMaterialStorageRef(buildMaterialFilePath(COURSE, LESSON, "notes.pdf", 1))
    for (const materialType of ["pdf", "document", "file"] as const) {
      expect(validateMaterialSources({ materialType, fileUrl: ref, externalUrl: null, content: null })).toBeNull()
    }
    expect(
      validateMaterialSources({ materialType: "pdf", fileUrl: "storage:learning/x", externalUrl: null, content: null }),
    ).toMatch(/Upload the file again/)
  })
})
