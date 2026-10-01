import type { ReactNode } from 'react'

export interface StatItem {
  label: string
  value: ReactNode
  hint?: ReactNode
}

export function StatGrid({ className, items }: { className: string; items: StatItem[] }) {
  return (
    <div className={className}>
      {items.map((item) => (
        <div key={item.label}>
          <span>{item.label}</span>
          <strong>{item.value}</strong>
          {item.hint !== undefined && <small>{item.hint}</small>}
        </div>
      ))}
    </div>
  )
}
