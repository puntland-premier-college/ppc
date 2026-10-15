import { AlertCircle, Check } from 'lucide-react'
import type { ReactNode } from 'react'

import { cn } from '@/lib/utils'

export function Notice({
  children,
  className,
  tone = 'success',
}: {
  children: ReactNode
  className?: string
  tone?: 'success' | 'error'
}) {
  const isError = tone === 'error'
  return (
    <div
      className={cn('save-notice', isError && 'save-notice-error', className)}
      role={isError ? 'alert' : 'status'}
    >
      {isError ? <AlertCircle /> : <Check />} {children}
    </div>
  )
}
