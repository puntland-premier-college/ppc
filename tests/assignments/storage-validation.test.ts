import { describe, expect, it } from "vitest"
import { MAX_ASSIGNMENT_FILE_BYTES } from "@/lib/assignments/storage-config"
import { validateAssignmentUploadFile } from "@/lib/assignments/storage-validation"

function pdfBytes(): Uint8Array {
  return new TextEncoder().encode("%PDF-1.4\n%")
}

describe("Assignment V1 storage validation", () => {
  it("accepts a PDF with matching magic bytes", async () => {
    const bytes = pdfBytes()
    const result = await validateAssignmentUploadFile({
      filename: "brief.pdf",
      mimeType: "application/pdf",
      size: bytes.byteLength,
      bytes,
    })
    expect(result.ok).toBe(true)
    if (result.ok) {
      expect(result.extension).toBe("pdf")
      expect(result.normalizedMime).toBe("application/pdf")
    }
  })

  it("rejects mismatched magic bytes", async () => {
    const bytes = new TextEncoder().encode("not a pdf")
    const result = await validateAssignmentUploadFile({
      filename: "brief.pdf",
      mimeType: "application/pdf",
      size: bytes.byteLength,
      bytes,
    })
    expect(result.ok).toBe(false)
  })

  it("rejects disallowed extensions", async () => {
    const bytes = pdfBytes()
    const result = await validateAssignmentUploadFile({
      filename: "payload.exe",
      mimeType: "application/octet-stream",
      size: bytes.byteLength,
      bytes,
    })
    expect(result.ok).toBe(false)
  })

  it("rejects oversized files", async () => {
    const bytes = pdfBytes()
    const result = await validateAssignmentUploadFile({
      filename: "brief.pdf",
      mimeType: "application/pdf",
      size: MAX_ASSIGNMENT_FILE_BYTES + 1,
      bytes,
    })
    expect(result.ok).toBe(false)
  })
})
