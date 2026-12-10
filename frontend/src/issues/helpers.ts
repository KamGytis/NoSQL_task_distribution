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
