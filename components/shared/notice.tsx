import { Check } from 'lucide-react'
import type { ReactNode } from 'react'

import { cn } from '@/lib/utils'

export function Notice({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <div className={cn('save-notice', className)} role="status">
      <Check /> {children}
    </div>
  )
}
