import type { IssueStatus, ProjectRole } from '../types'

const STATUS_LABELS: Record<IssueStatus, string> = {
    TODO: 'To do',
    IN_PROGRESS: 'In progress',
    DONE: 'Done',
}

export const statusLabel = (status: IssueStatus) => STATUS_LABELS[status]

const RANK: Record<ProjectRole, number> = { VIEWER: 0, MEMBER: 1, ADMIN: 2 }

/** True when the role is at least the minimum, the same rule the backend uses. */
export function hasRole(role: ProjectRole | null | undefined, minimum: ProjectRole): boolean {
    return role != null && RANK[role] >= RANK[minimum]
}

const NEXT_STATUSES: Record<IssueStatus, IssueStatus[]> = {
    TODO: ['IN_PROGRESS'],
    IN_PROGRESS: ['TODO', 'DONE'],
    DONE: ['IN_PROGRESS'],
}

/** Statuses an issue can move to next, matching IssueStatus.nextStatuses() on the backend. */
export const nextStatuses = (status: IssueStatus) => NEXT_STATUSES[status]

export function personName(person: { firstName: string | null; lastName: string | null; email: string | null } | null) {
    if (!person) return 'Unknown user'
    const full = [person.firstName, person.lastName].filter(Boolean).join(' ')
    return full || person.email || 'Unknown user'
}

export const formatDateTime = (iso: string) =>
    new Date(iso).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' })
