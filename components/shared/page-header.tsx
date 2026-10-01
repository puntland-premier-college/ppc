import type { ReactNode } from 'react'

interface PageHeaderProps {
  className: string
  eyebrow: ReactNode
  title: ReactNode
  description: ReactNode
  as?: 'div' | 'header'
  children?: ReactNode
}

export function PageHeader({ className, eyebrow, title, description, as: Tag = 'div', children }: PageHeaderProps) {
  return (
    <Tag className={className}>
      <div>
        <div className="eyebrow orange-text">{eyebrow}</div>
        <h1>{title}</h1>
        <p>{description}</p>
      </div>
      {children}
    </Tag>
  )
}
