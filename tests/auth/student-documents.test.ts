import { describe, expect, it } from "vitest"

import {
  isStudentDocumentType,
  safeDocumentFileName,
  STUDENT_DOCUMENT_MAX_BYTES,
  validateStudentDocument,
} from "@/lib/student/documents-shared"

const ok = { type: "certificate", fileName: "cert.pdf", size: 1000, mime: "application/pdf" }

describe("student portal documents", () => {
  it("accepts the registration document types", () => {
    for (const t of ["photo", "national_id", "certificate", "transcript", "transfer_documents", "other"]) {
      expect(isStudentDocumentType(t)).toBe(true)
    }
    expect(isStudentDocumentType("passport_scan")).toBe(false)
  })

  it("validates type, file kind and size", () => {
    expect(validateStudentDocument(ok)).toBeNull()
    expect(validateStudentDocument({ ...ok, type: "bad" })).toMatch(/document type/)
    expect(validateStudentDocument({ ...ok, mime: "application/zip" })).toMatch(/PDF, JPG, PNG or WEBP/)
    expect(validateStudentDocument({ ...ok, size: 0 })).toMatch(/Choose a file/)
    expect(validateStudentDocument({ ...ok, size: STUDENT_DOCUMENT_MAX_BYTES + 1 })).toMatch(/10 MB/)
    expect(validateStudentDocument({ ...ok, fileName: " " })).toMatch(/Choose a file/)
  })

  it("makes safe storage file names", () => {
    expect(safeDocumentFileName("C:\\Users\\me\\Shahaado Sare (1).PDF")).toBe("Shahaado-Sare-1.pdf")
    expect(safeDocumentFileName("../../etc/passwd")).toBe("passwd")
    expect(safeDocumentFileName("....")).toBe("document")
  })
})
