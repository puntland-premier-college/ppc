"use server"

/**
 * Server Actions for course learning content (modules / lessons / materials).
 * Session client + authorizeContentManagerCaller — never service_role.
 */

import {
  runCreateLesson,
  runCreateMaterial,
  runPrepareMaterialUpload,
  runCreateModule,
  runReorderLesson,
  runReorderMaterial,
  runReorderModule,
  runSetLessonPublished,
  runUpdateLesson,
  runUpdateMaterial,
  runUpdateModule,
  type ContentMutationResult,
  type MaterialUploadTicket,
} from "@/lib/learning/content-mutations"

export type { ContentMutationResult, MaterialUploadTicket }

export async function createModule(
  formData: FormData,
): Promise<ContentMutationResult> {
  return runCreateModule(formData)
}

export async function updateModule(
  formData: FormData,
): Promise<ContentMutationResult> {
  return runUpdateModule(formData)
}

export async function reorderModule(
  formData: FormData,
): Promise<ContentMutationResult> {
  return runReorderModule(formData)
}

export async function createLesson(
  formData: FormData,
): Promise<ContentMutationResult> {
  return runCreateLesson(formData)
}

export async function updateLesson(
  formData: FormData,
): Promise<ContentMutationResult> {
  return runUpdateLesson(formData)
}

export async function setLessonPublished(
  formData: FormData,
): Promise<ContentMutationResult> {
  return runSetLessonPublished(formData)
}

export async function reorderLesson(
  formData: FormData,
): Promise<ContentMutationResult> {
  return runReorderLesson(formData)
}

export async function createMaterial(
  formData: FormData,
): Promise<ContentMutationResult> {
  return runCreateMaterial(formData)
}

export async function updateMaterial(
  formData: FormData,
): Promise<ContentMutationResult> {
  return runUpdateMaterial(formData)
}

export async function reorderMaterial(
  formData: FormData,
): Promise<ContentMutationResult> {
  return runReorderMaterial(formData)
}

export async function prepareMaterialUpload(
  formData: FormData,
): Promise<MaterialUploadTicket> {
  return runPrepareMaterialUpload(formData)
}
