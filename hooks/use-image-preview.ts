'use client'

import { useEffect, useRef, useState } from 'react'
import type { ChangeEvent } from 'react'

/** Local preview for an image picked in a file input. Nothing is uploaded. */
export function useImagePreview() {
  const [preview, setPreview] = useState<string | null>(null)
  const previewRef = useRef<string | null>(null)

  const replace = (next: string | null) => {
    if (previewRef.current) URL.revokeObjectURL(previewRef.current)
    previewRef.current = next
    setPreview(next)
  }

  useEffect(
    () => () => {
      if (previewRef.current) URL.revokeObjectURL(previewRef.current)
    },
    [],
  )

  const onFileChange = (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0]
    if (file) replace(URL.createObjectURL(file))
  }

  return { preview, onFileChange, clear: () => replace(null) }
}
