import { History } from 'lucide-react'

import type { SettingsHistoryEntry } from '@/lib/settings/settings'
import { formatInstantInEat } from '@/lib/timezone/somalia'

/** Read-only list of who changed a settings section, when, and what changed. */
export function SettingsHistory({ title, entries }: { title: string; entries: SettingsHistoryEntry[] }) {
  return (
    <section className="settings-card settings-history">
      <header className="settings-card-head">
        <div>
          <h2>
            <History aria-hidden /> {title}
          </h2>
          <p>Every save is recorded and cannot be edited. Check this if a student reports a payment went to the wrong number.</p>
        </div>
      </header>
      {entries.length ? (
        <ol>
          {entries.map((e) => (
            <li key={e.id}>
              <div className="settings-history-meta">
                <strong>{e.changedByName}</strong>
                <span>{formatInstantInEat(e.changedAt)}</span>
              </div>
              <ul>
                {e.changes.map((c, i) => (
                  <li key={i}>{c}</li>
                ))}
              </ul>
            </li>
          ))}
        </ol>
      ) : (
        <p className="finance-empty">No changes yet.</p>
      )}
    </section>
  )
}
