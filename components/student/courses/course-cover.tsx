import { BookOpen } from 'lucide-react'
import type { ReactNode } from 'react'

import type { Accent } from '@/types'

/**
 * Course cover: the uploaded image when there is one, otherwise a branded
 * placeholder with the course code so every card still looks finished.
 * Signed URLs are short-lived, so next/image caching is not used.
 */
export function CourseCover({
  coverUrl,
  courseCode,
  title,
  accent,
  className,
  eager,
  children,
}: {
  coverUrl: string | null
  courseCode: string
  title: string
  accent: Accent
  className?: string
  /** Load immediately (above the fold). */
  eager?: boolean
  children?: ReactNode
}) {
  return (
    <div className={`course-cover accent-${accent}${className ? ` ${className}` : ''}`}>
      {coverUrl ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={coverUrl} alt={`Cover image for ${title}`} loading={eager ? 'eager' : 'lazy'} />
      ) : (
        <div className="course-cover-fallback" aria-hidden="true">
          <BookOpen />
          <span>{courseCode}</span>
        </div>
      )}
      {children}
    </div>
  )
}
