import type { DailyActivity } from '../types'

export interface EventSeries {
    type: string
    label: string
    /** CSS custom property that holds the series color. */
    color: string
}

/** Fixed order, so each event type keeps its color whatever the data contains. */
export const EVENT_SERIES: EventSeries[] = [
    { type: 'ISSUE_CREATED', label: 'Created', color: 'var(--series-1)' },
    { type: 'ISSUE_UPDATED', label: 'Updated', color: 'var(--series-2)' },
    { type: 'ISSUE_TRANSITIONED', label: 'Status changed', color: 'var(--series-3)' },
    { type: 'ISSUE_DELETED', label: 'Deleted', color: 'var(--series-4)' },
]

export const OTHER_SERIES: EventSeries = { type: 'OTHER', label: 'Other', color: 'var(--series-other)' }

export function seriesFor(eventType: string): EventSeries {
    return EVENT_SERIES.find((s) => s.type === eventType) ?? OTHER_SERIES
}

/** A date as YYYY-MM-DD in local time. */
export function isoDate(date: Date): string {
    const pad = (n: number) => String(n).padStart(2, '0')
    return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`
}

/** The range ending today that covers the given number of days, today included. */
export function lastDays(days: number, today = new Date()): { from: string; to: string } {
    const from = new Date(today.getFullYear(), today.getMonth(), today.getDate() - (days - 1))
    return { from: isoDate(from), to: isoDate(today) }
}

/** Every day from `from` to `to`, both included. */
export function daysBetween(from: string, to: string): string[] {
    const [fy, fm, fd] = from.split('-').map(Number)
    const [ty, tm, td] = to.split('-').map(Number)
    const end = new Date(ty, tm - 1, td)
    const days: string[] = []
    for (let d = new Date(fy, fm - 1, fd); d <= end && days.length <= 366; d.setDate(d.getDate() + 1)) {
        days.push(isoDate(d))
    }
    return days
}

export interface DayRow {
    day: string
    counts: Record<string, number>
    total: number
}

/** One row per day in the range, with zero for days and types that had no events. */
export function toDayRows(activity: DailyActivity[], from: string, to: string): DayRow[] {
    const rows = new Map<string, DayRow>(daysBetween(from, to).map((day) => [day, { day, counts: {}, total: 0 }]))
    for (const a of activity) {
        const row = rows.get(a.day)
        if (!row) continue
        const type = seriesFor(a.eventType).type
        row.counts[type] = (row.counts[type] ?? 0) + a.count
        row.total += a.count
    }
    return [...rows.values()]
}

/** The series present in the rows, in their fixed order. */
export function presentSeries(rows: DayRow[]): EventSeries[] {
    return [...EVENT_SERIES, OTHER_SERIES].filter((s) => rows.some((r) => (r.counts[s.type] ?? 0) > 0))
}

/** A rounded axis maximum with about four steps. */
export function niceTicks(max: number): number[] {
    if (max <= 0) return [0, 1]
    const rough = max / 4
    const magnitude = 10 ** Math.floor(Math.log10(rough))
    const step = [1, 2, 5, 10].map((m) => m * magnitude).find((s) => s >= rough) ?? magnitude * 10
    const ticks: number[] = []
    for (let t = 0; t < max + step; t += step) ticks.push(t)
    return ticks
}

export const formatDay = (day: string, options: Intl.DateTimeFormatOptions = { month: 'short', day: 'numeric' }) => {
    const [y, m, d] = day.split('-').map(Number)
    return new Date(y, m - 1, d).toLocaleDateString(undefined, options)
}
