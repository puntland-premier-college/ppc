"use server"

import { confirmMyDocument, deleteMyDocument, prepareMyDocumentUpload } from "@/lib/student/documents"

export async function prepareStudentDocumentUpload(input: {
  type: string
  fileName: string
  size: number
  mime: string
}) {
  return prepareMyDocumentUpload(input)
}

export async function confirmStudentDocument(input: {
  type: string
  path: string
  fileName: string
  size: number
  mime: string
}) {
  return confirmMyDocument(input)
}

export async function removeStudentDocument(id: string) {
  return deleteMyDocument(id)
}
