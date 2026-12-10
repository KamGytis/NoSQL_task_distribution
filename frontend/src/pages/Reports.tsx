import { useEffect, useState } from 'react'
import { useParams } from 'react-router-dom'
import { getErrorMessage } from '../api/errors'
import { getProject } from '../api/projects'
import { getDailyActivity, getEventCounts } from '../api/reports'
import type { DateRange } from '../api/reports'
import ActivityChart from '../components/ActivityChart'
import ProjectNav from '../components/ProjectNav'
import { EVENT_SERIES, OTHER_SERIES, formatDay, lastDays, presentSeries, seriesFor, toDayRows } from '../reports/helpers'
import type { DayRow } from '../reports/helpers'
import type { EventCount, Project } from '../types'

const PRESETS = [7, 30, 90]
const MAX_DAYS = 366

interface Report {
    range: DateRange
    totals: Record<string, number>
    rows: DayRow[]
}

function rangeError(range: DateRange): string {
    if (!range.from || !range.to) return 'Choose both dates'
    if (range.to < range.from) return 'The end date must be on or after the start date'
    const days = (Date.parse(range.to) - Date.parse(range.from)) / 86_400_000
    if (days >= MAX_DAYS) return `Choose a range of at most ${MAX_DAYS} days`
    return ''
}

function totalsByType(counts: EventCount[]): Record<string, number> {
    const totals: Record<string, number> = {}
    for (const c of counts) {
        const type = seriesFor(c.eventType).type
        totals[type] = (totals[type] ?? 0) + c.count
    }
    return totals
}

export default function Reports() {
    const { id } = useParams()
    const [project, setProject] = useState<Project | null>(null)
    const [range, setRange] = useState<DateRange>(() => lastDays(30))
    const [report, setReport] = useState<Report | null>(null)
    const [error, setError] = useState('')

    useEffect(() => {
        if (!id) return
        let cancelled = false
        getProject(id)
            .then((p) => !cancelled && setProject(p))
            .catch((err) => !cancelled && setError(getErrorMessage(err)))
        return () => {
            cancelled = true
        }
    }, [id])

    const invalid = rangeError(range)

    useEffect(() => {
        if (!id || invalid) return
        let cancelled = false
        Promise.all([getEventCounts(id, range), getDailyActivity(id, range)])
            .then(([counts, activity]) => {
                if (cancelled) return
                setReport({ range, totals: totalsByType(counts), rows: toDayRows(activity, range.from, range.to) })
                setError('')
            })
            .catch((err) => !cancelled && setError(getErrorMessage(err)))
        return () => {
            cancelled = true
        }
    }, [id, range, invalid])

    if (!id) return null

    const current = report && report.range === range ? report : null
    const total = current ? Object.values(current.totals).reduce((a, b) => a + b, 0) : 0
    const tiles = current ? [...EVENT_SERIES, ...(current.totals.OTHER ? [OTHER_SERIES] : [])] : []

    return (
        <div className="stack-lg">
            <ProjectNav projectId={id} projectKey={project?.key} projectName={project?.name} />
            <h1>Reports</h1>

            <div className="panel form-row">
                <div className="field">
                    <label htmlFor="report-from">From</label>
                    <input
                        id="report-from"
                        type="date"
                        value={range.from}
                        max={range.to}
                        onChange={(e) => setRange({ ...range, from: e.target.value })}
                    />
                </div>
                <div className="field">
                    <label htmlFor="report-to">To</label>
                    <input
                        id="report-to"
                        type="date"
                        value={range.to}
                        min={range.from}
                        onChange={(e) => setRange({ ...range, to: e.target.value })}
                    />
                </div>
                <div className="actions">
                    {PRESETS.map((days) => (
                        <button
                            key={days}
                            type="button"
                            className="btn-secondary btn-small"
                            onClick={() => setRange(lastDays(days))}
                        >
                            Last {days} days
                        </button>
                    ))}
                </div>
            </div>

            {invalid && <p className="error">{invalid}</p>}
            {!invalid && error && <p className="error">{error}</p>}
            {!invalid && !error && !current && <p className="muted">Loading...</p>}

            {!invalid && current && (
                <>
                    <section aria-label="Totals" className="stat-row">
                        <div className="stat-tile">
                            <span className="stat-label">All events</span>
                            <span className="stat-value">{total}</span>
                        </div>
                        {tiles.map((s) => (
                            <div key={s.type} className="stat-tile">
                                <span className="stat-label">
                                    <span className="swatch" style={{ background: s.color }} />
                                    {s.label}
                                </span>
                                <span className="stat-value">{current.totals[s.type] ?? 0}</span>
                            </div>
                        ))}
                    </section>

                    <section className="panel stack" aria-label="Activity">
                        <h2>
                            Events per day, {formatDay(range.from)} – {formatDay(range.to)}
                        </h2>
                        {total === 0 ? (
                            <p className="muted">No activity in this period</p>
                        ) : (
                            <>
                                <ActivityChart rows={current.rows} />
                                <details>
                                    <summary>Show as table</summary>
                                    <ActivityTable rows={current.rows} />
                                </details>
                            </>
                        )}
                    </section>
                </>
            )}
        </div>
    )
}

function ActivityTable({ rows }: { rows: DayRow[] }) {
    const series = presentSeries(rows)
    return (
        <table className="members-table data-table">
            <thead>
                <tr>
                    <th>Day</th>
                    {series.map((s) => (
                        <th key={s.type} className="cell-right">
                            {s.label}
                        </th>
                    ))}
                    <th className="cell-right">Total</th>
                </tr>
            </thead>
            <tbody>
                {rows
                    .filter((r) => r.total > 0)
                    .map((r) => (
                        <tr key={r.day}>
                            <td>{formatDay(r.day, { year: 'numeric', month: 'short', day: 'numeric' })}</td>
                            {series.map((s) => (
                                <td key={s.type} className="cell-right">
                                    {r.counts[s.type] ?? 0}
                                </td>
                            ))}
                            <td className="cell-right">{r.total}</td>
                        </tr>
                    ))}
            </tbody>
        </table>
    )
}
