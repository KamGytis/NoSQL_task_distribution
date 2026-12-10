import { useState } from 'react'
import { formatDay, niceTicks, presentSeries } from '../reports/helpers'
import type { DayRow } from '../reports/helpers'

const WIDTH = 720
const HEIGHT = 240
const PAD = { top: 12, right: 8, bottom: 28, left: 36 }
const GAP = 2
const RADIUS = 4

/** A bar segment whose top corners are rounded, for the end of a stack. */
function roundedTop(x: number, y: number, w: number, h: number): string {
    const r = Math.min(RADIUS, w / 2, h)
    return `M${x},${y + h} V${y + r} Q${x},${y} ${x + r},${y} H${x + w - r} Q${x + w},${y} ${x + w},${y + r} V${y + h} Z`
}

export default function ActivityChart({ rows }: { rows: DayRow[] }) {
    const [active, setActive] = useState<number | null>(null)
    const series = presentSeries(rows)
    const ticks = niceTicks(Math.max(...rows.map((r) => r.total), 0))
    const yMax = ticks[ticks.length - 1]
    const plotW = WIDTH - PAD.left - PAD.right
    const plotH = HEIGHT - PAD.top - PAD.bottom
    const slot = plotW / rows.length
    const barW = Math.max(Math.min(slot - GAP, 28), 1)
    const y = (value: number) => PAD.top + plotH - (value / yMax) * plotH
    const labelEvery = Math.ceil(rows.length / 6)
    const hovered = active === null ? null : rows[active]

    return (
        <div className="chart">
            <ul className="legend" aria-label="Legend">
                {series.map((s) => (
                    <li key={s.type}>
                        <span className="swatch" style={{ background: s.color }} />
                        {s.label}
                    </li>
                ))}
            </ul>
            <div className="chart-plot">
                <svg viewBox={`0 0 ${WIDTH} ${HEIGHT}`} role="img" aria-label="Events per day, stacked by type">
                    {ticks.map((t) => (
                        <g key={t}>
                            <line x1={PAD.left} x2={WIDTH - PAD.right} y1={y(t)} y2={y(t)} className="grid" />
                            <text x={PAD.left - 6} y={y(t)} className="axis-label" textAnchor="end" dominantBaseline="middle">
                                {t}
                            </text>
                        </g>
                    ))}
                    {rows.map((row, i) => {
                        const x = PAD.left + i * slot + (slot - barW) / 2
                        let base = 0
                        const parts = series.filter((s) => (row.counts[s.type] ?? 0) > 0)
                        return (
                            <g key={row.day}>
                                {parts.map((s, j) => {
                                    const value = row.counts[s.type]
                                    const top = y(base + value)
                                    const bottom = y(base)
                                    base += value
                                    // The gap sits on top of every segment except the last, separating the stack.
                                    const isLast = j === parts.length - 1
                                    const h = Math.max(bottom - top - (isLast ? 0 : GAP), 1)
                                    return isLast ? (
                                        <path key={s.type} d={roundedTop(x, top, barW, h)} fill={s.color} />
                                    ) : (
                                        <rect key={s.type} x={x} y={top + GAP} width={barW} height={h} fill={s.color} />
                                    )
                                })}
                                {i % labelEvery === 0 && (
                                    <text x={x + barW / 2} y={HEIGHT - 8} className="axis-label" textAnchor="middle">
                                        {formatDay(row.day)}
                                    </text>
                                )}
                                <rect
                                    x={PAD.left + i * slot}
                                    y={PAD.top}
                                    width={slot}
                                    height={plotH}
                                    className={active === i ? 'hit active' : 'hit'}
                                    tabIndex={0}
                                    aria-label={`${formatDay(row.day)}: ${row.total} events`}
                                    onMouseEnter={() => setActive(i)}
                                    onMouseLeave={() => setActive(null)}
                                    onFocus={() => setActive(i)}
                                    onBlur={() => setActive(null)}
                                />
                            </g>
                        )
                    })}
                    <line x1={PAD.left} x2={WIDTH - PAD.right} y1={y(0)} y2={y(0)} className="baseline" />
                </svg>
                {hovered && active !== null && (
                    <div
                        className="tooltip"
                        role="status"
                        style={{
                            left: `${((PAD.left + (active + 0.5) * slot) / WIDTH) * 100}%`,
                            transform: active > rows.length / 2 ? 'translateX(-100%)' : undefined,
                        }}
                    >
                        <strong>{formatDay(hovered.day, { weekday: 'short', month: 'short', day: 'numeric' })}</strong>
                        {series.map((s) => (
                            <div key={s.type} className="tooltip-row">
                                <span className="swatch" style={{ background: s.color }} />
                                <span>{s.label}</span>
                                <span className="tooltip-value">{hovered.counts[s.type] ?? 0}</span>
                            </div>
                        ))}
                        <div className="tooltip-row tooltip-total">
                            <span />
                            <span>Total</span>
                            <span className="tooltip-value">{hovered.total}</span>
                        </div>
                    </div>
                )}
            </div>
        </div>
    )
}
