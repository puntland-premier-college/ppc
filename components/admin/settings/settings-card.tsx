import type { ReactNode } from 'react'

import { formatInstantInEat } from '@/lib/timezone/somalia'

/** Frame shared by every settings section: title, explanation, last change, body. */
export function SettingsCard({
  title,
  description,
  updatedAt,
  updatedByName,
  children,
}: {
  title: string
  description: string
  updatedAt?: string | null
  updatedByName?: string | null
  children: ReactNode
}) {
  return (
    <section className="settings-card">
      <header className="settings-card-head">
        <div>
          <h2>{title}</h2>
          <p>{description}</p>
        </div>
        {updatedAt !== undefined ? (
          <p className="settings-updated">
            {updatedAt
              ? `Last saved ${formatInstantInEat(updatedAt)}${updatedByName ? ` by ${updatedByName}` : ''}`
              : 'Not saved yet · showing defaults'}
          </p>
        ) : null}
      </header>
      {children}
    </section>
  )
}
