'use client'

/**
 * Small, dependency-free charts for admin reports.
 * Rules followed (dataviz skill): fixed categorical order, thin marks with rounded
 * data ends, a 2px gap between adjacent fills, a tooltip on hover/focus, a legend for
 * two or more series, text in text colours (never the series colour), and every
 * chart ships with a table view.
 */

import { Download, Printer, Table2 } from 'lucide-react'
import { useId, useState, type ReactNode } from 'react'

export type Datum = { label: string; value: number; hint?: string }
export type Series = { key: string; label: string }

const fmt = (v: number, unit?: string) =>
  unit === 'usd'
    ? `USD ${v.toLocaleString('en-US', { minimumFractionDigits: 0, maximumFractionDigits: 2 })}`
    : unit === '%'
      ? `${v}%`
      : v.toLocaleString('en-US')

/* --------------------------------- tooltip -------------------------------- */

function Tip({ text, children, className }: { text: string; children: ReactNode; className?: string }) {
  return (
    <span className={`rpt-tip-anchor${className ? ` ${className}` : ''}`} tabIndex={0} aria-label={text}>
      {children}
      <span className="rpt-tip" role="tooltip">
        {text}
      </span>
    </span>
  )
}

/* ------------------------------ chart frame ------------------------------- */

export function ChartCard({
  title,
  subtitle,
  children,
  table,
  empty,
}: {
  title: string
  subtitle?: string
  children: ReactNode
  /** Rows shown in the "table view" for screen readers, print and CSV. */
  table?: { columns: string[]; rows: Array<Array<string | number>> }
  empty?: boolean
}) {
  const [showTable, setShowTable] = useState(false)
  return (
    <section className="rpt-card">
      <header className="rpt-card-head">
        <div>
          <h2>{title}</h2>
          {subtitle ? <p>{subtitle}</p> : null}
        </div>
        {table && !empty ? (
          <div className="rpt-card-tools">
            <button type="button" className="rpt-tool" aria-pressed={showTable} onClick={() => setShowTable((v) => !v)}>
              <Table2 aria-hidden /> {showTable ? 'Chart' : 'Table'}
            </button>
            <CsvButton filename={title} columns={table.columns} rows={table.rows} compact />
          </div>
        ) : null}
      </header>
      {empty ? (
        <p className="rpt-empty">No data yet.</p>
      ) : showTable && table ? (
        <DataTable columns={table.columns} rows={table.rows} />
      ) : (
        children
      )}
    </section>
  )
}

/* -------------------------------- KPI tiles ------------------------------- */

export type Kpi = { label: string; value: string; note?: string; tone?: 'good' | 'warn' | 'bad' }

export function KpiTiles({ items }: { items: Kpi[] }) {
  return (
    <div className="rpt-kpis">
      {items.map((k) => (
        <div key={k.label} className={k.tone ? `is-${k.tone}` : undefined}>
          <span>{k.label}</span>
          <strong>{k.value}</strong>
          {k.note ? <small>{k.note}</small> : null}
        </div>
      ))}
    </div>
  )
}

/* ------------------------------ horizontal bars --------------------------- */

/** One series, sorted by the caller. Value printed at the bar end (selective labels). */
export function BarList({ data, unit, max }: { data: Datum[]; unit?: string; max?: number }) {
  const top = Math.max(1, max ?? Math.max(...data.map((d) => d.value)))
  return (
    <ul className="rpt-barlist">
      {data.map((d) => (
        <li key={d.label}>
          <span className="rpt-barlist-label" title={d.label}>
            {d.label}
          </span>
          <Tip text={`${d.label}: ${fmt(d.value, unit)}${d.hint ? ` · ${d.hint}` : ''}`} className="rpt-barlist-track">
            <i style={{ width: `${Math.max(d.value > 0 ? 1.5 : 0, (d.value / top) * 100)}%` }} />
          </Tip>
          <span className="rpt-barlist-value">{fmt(d.value, unit)}</span>
        </li>
      ))}
    </ul>
  )
}

/* ------------------------------ column chart ------------------------------ */

/**
 * Top of the column axis: the largest total rounded up to an even whole number (at least 2),
 * so the middle gridline is a whole number too (max 1 → axis 0 / 1 / 2, not 0 / 1 / 1).
 */
export function columnAxisTop(totals: number[]): number {
  const max = Math.ceil(Math.max(0, ...totals.filter((t) => Number.isFinite(t))))
  return Math.max(2, max % 2 === 0 ? max : max + 1)
}

/**
 * Vertical columns over time. `series` with one entry = plain columns (no legend);
 * two or more = stacked columns with a legend.
 */
export function ColumnChart({
  points,
  series,
  unit,
  height = 180,
}: {
  points: Array<{ label: string; values: Record<string, number> }>
  series: Series[]
  unit?: string
  height?: number
}) {
  const totals = points.map((p) => series.reduce((t, s) => t + (p.values[s.key] ?? 0), 0))
  const top = columnAxisTop(totals)
  // Top, middle and base labels for the 100% / 50% / 0% gridlines.
  const ticks = [top, top / 2, 0]
  return (
    <div className="rpt-columns-wrap">
      {series.length > 1 ? <Legend series={series} /> : null}
      <div className="rpt-columns" style={{ height }}>
        <div className="rpt-columns-axis" aria-hidden>
          {ticks.map((t, i) => (
            <span key={['top', 'mid', 'base'][i]}>{fmt(t, unit)}</span>
          ))}
        </div>
        <div className="rpt-columns-plot">
          {[0, 50, 100].map((p) => (
            <i key={p} className="rpt-gridline" style={{ bottom: `${p}%` }} aria-hidden />
          ))}
          {points.map((p, i) => (
            <div key={p.label} className="rpt-column">
              <Tip
                text={`${p.label}: ${series.length > 1 ? series.map((s) => `${s.label} ${fmt(p.values[s.key] ?? 0, unit)}`).join(', ') + ' · ' : ''}total ${fmt(totals[i], unit)}`}
                className="rpt-column-stack"
              >
                {series.map((s, si) => {
                  const v = p.values[s.key] ?? 0
                  if (!v) return null
                  return <b key={s.key} className={`series-${si + 1}`} style={{ height: `${(v / top) * 100}%` }} />
                })}
              </Tip>
              <span className="rpt-column-label">{p.label}</span>
            </div>
          ))}
        </div>
      </div>
    </div>
  )
}

/* --------------------------------- donut ---------------------------------- */

/** Composition of up to 6 parts; legend with value and share always shown. */
export function Donut({ data, unit, centerLabel }: { data: Datum[]; unit?: string; centerLabel?: string }) {
  const id = useId()
  const total = data.reduce((t, d) => t + d.value, 0)
  const r = 52
  const c = 2 * Math.PI * r
  let offset = 0
  return (
    <div className="rpt-donut">
      <svg viewBox="0 0 140 140" role="img" aria-labelledby={`${id}-t`}>
        <title id={`${id}-t`}>{data.map((d) => `${d.label} ${fmt(d.value, unit)}`).join(', ')}</title>
        <circle cx="70" cy="70" r={r} className="rpt-donut-track" />
        {total > 0
          ? data.map((d, i) => {
              const len = (d.value / total) * c
              const gap = data.filter((x) => x.value > 0).length > 1 ? 2 : 0
              const seg = (
                <circle
                  key={d.label}
                  cx="70"
                  cy="70"
                  r={r}
                  className={`rpt-donut-seg series-stroke-${i + 1}`}
                  strokeDasharray={`${Math.max(0, len - gap)} ${c}`}
                  strokeDashoffset={-offset}
                >
                  <title>{`${d.label}: ${fmt(d.value, unit)} (${Math.round((d.value / total) * 100)}%)`}</title>
                </circle>
              )
              offset += len
              return seg
            })
          : null}
        <text x="70" y="66" textAnchor="middle" className="rpt-donut-total">
          {fmt(total, unit === 'usd' ? undefined : unit)}
        </text>
        <text x="70" y="84" textAnchor="middle" className="rpt-donut-caption">
          {centerLabel ?? 'Total'}
        </text>
      </svg>
      <ul className="rpt-legend-list">
        {data.map((d, i) => (
          <li key={d.label}>
            <i className={`series-${i + 1}`} aria-hidden />
            <span>{d.label}</span>
            <strong>{fmt(d.value, unit)}</strong>
            <small>{total ? `${Math.round((d.value / total) * 100)}%` : '—'}</small>
          </li>
        ))}
      </ul>
    </div>
  )
}

function Legend({ series }: { series: Series[] }) {
  return (
    <ul className="rpt-legend">
      {series.map((s, i) => (
        <li key={s.key}>
          <i className={`series-${i + 1}`} aria-hidden /> {s.label}
        </li>
      ))}
    </ul>
  )
}

/* ------------------------------ table + export ---------------------------- */

export function DataTable({ columns, rows }: { columns: string[]; rows: Array<Array<string | number>> }) {
  return (
    <div className="rpt-table-wrap">
      <table className="rpt-table">
        <thead>
          <tr>
            {columns.map((c) => (
              <th key={c}>{c}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((r, i) => (
            <tr key={i}>
              {r.map((cell, j) => (
                <td key={j} className={typeof cell === 'number' ? 'num' : undefined}>
                  {typeof cell === 'number' ? cell.toLocaleString('en-US') : cell}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

function csvCell(v: string | number): string {
  const s = String(v ?? '')
  // Neutralise spreadsheet formulas and quote when needed.
  const safe = /^[=+\-@]/.test(s) ? `'${s}` : s
  return /[",\n]/.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe
}

export function CsvButton({
  filename,
  columns,
  rows,
  compact,
}: {
  filename: string
  columns: string[]
  rows: Array<Array<string | number>>
  compact?: boolean
}) {
  function download() {
    const text = [columns, ...rows].map((r) => r.map(csvCell).join(',')).join('\r\n')
    const blob = new Blob(['﻿' + text], { type: 'text/csv;charset=utf-8' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = `${filename.replace(/[^a-z0-9]+/gi, '-').toLowerCase()}.csv`
    a.click()
    URL.revokeObjectURL(url)
  }
  return (
    <button type="button" className={compact ? 'rpt-tool' : 'outline-button cce-icon-button'} onClick={download}>
      <Download aria-hidden /> CSV
    </button>
  )
}

export function PrintButton() {
  return (
    <button type="button" className="outline-button cce-icon-button no-print" onClick={() => window.print()}>
      <Printer aria-hidden /> Print
    </button>
  )
}
