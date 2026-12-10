import { statusLabel } from '../issues/helpers'
import type { IssueStatus } from '../types'

const CLASSES: Record<IssueStatus, string> = {
    TODO: 'badge status-todo',
    IN_PROGRESS: 'badge status-progress',
    DONE: 'badge status-done',
}

export default function StatusBadge({ status }: { status: IssueStatus }) {
    return <span className={CLASSES[status]}>{statusLabel(status)}</span>
}
