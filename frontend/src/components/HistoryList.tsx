import { formatDateTime, personName, statusLabel } from '../issues/helpers'
import type { FieldChange, HistoryEntry, IssueStatus } from '../types'

const ACTION_TEXT: Record<HistoryEntry['action'], string> = {
    CREATED: 'created the issue',
    UPDATED: 'updated the issue',
    TRANSITIONED: 'changed the status',
    DELETED: 'deleted the issue',
}

function showValue(field: string, value: string | null): string {
    if (value == null) return 'none'
    if (field === 'status') return statusLabel(value as IssueStatus) ?? value
    return value
}

function describe(change: FieldChange): string {
    const { field, oldValue, newValue } = change
    if (oldValue == null) return `${field}: ${showValue(field, newValue)}`
    return `${field}: ${showValue(field, oldValue)} → ${showValue(field, newValue)}`
}

export default function HistoryList({ entries }: { entries: HistoryEntry[] }) {
    if (entries.length === 0) return <p className="muted">No history yet</p>
    return (
        <ol className="timeline">
            {entries.map((entry) => (
                <li key={entry.id}>
                    <p>
                        <strong>{personName(entry.actor)}</strong> {ACTION_TEXT[entry.action]}
                        <span className="muted"> · {formatDateTime(entry.createdAt)}</span>
                    </p>
                    {entry.action !== 'CREATED' && entry.changes.length > 0 && (
                        <ul className="changes">
                            {entry.changes.map((c) => (
                                <li key={c.field}>{describe(c)}</li>
                            ))}
                        </ul>
                    )}
                </li>
            ))}
        </ol>
    )
}
