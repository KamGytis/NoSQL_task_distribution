export interface User {
    id: string
    firstName: string
    lastName: string
    email: string
    /** ISO date, e.g. 2000-05-14. Empty for accounts made before dates of birth were stored. */
    dateOfBirth: string | null
    createdAt: string
}

export interface LoginPayload {
    email: string
    password: string
}

export interface RegisterPayload extends LoginPayload {
    firstName: string
    lastName: string
    /** ISO date, e.g. 2000-05-14 */
    dateOfBirth: string
}
export type ProjectRole = 'ADMIN' | 'MEMBER' | 'VIEWER'

export interface Member {
    userId: string
    firstName: string | null
    lastName: string | null
    email: string | null
    role: ProjectRole
}

export interface Project {
    id: string
    key: string
    name: string
    description: string | null
    leadId: string
    members: Member[]
    myRole: ProjectRole | null
    createdAt: string
}

export interface Invitation {
    id: string
    projectId: string
    projectName: string
    role: ProjectRole
    status: 'PENDING' | 'ACCEPTED' | 'DECLINED'
    invitedByName: string | null
    createdAt: string
}

export interface CreateProjectPayload {
    key: string
    name: string
    description: string | null
}

export interface UpdateProjectPayload {
    name: string
    description: string | null
}
export type IssueStatus = 'TODO' | 'IN_PROGRESS' | 'DONE'

export interface Issue {
    id: string
    key: string
    projectId: string
    title: string
    description: string | null
    status: IssueStatus
    reporterId: string
    assigneeId: string | null
    createdAt: string
    sprintId: string | null
}

export interface IssuePayload {
    title: string
    description: string | null
}

export interface BoardColumn {
    status: IssueStatus
    title: string
    movesTo: IssueStatus[]
    count: number
    issues: Issue[]
}

export interface Board {
    projectId: string
    projectKey: string
    projectName: string
    myRole: ProjectRole | null
    columns: BoardColumn[]
}

export type SprintStatus = 'PLANNED' | 'ACTIVE' | 'COMPLETED'

export interface Sprint {
    id: string
    projectId: string
    name: string
    status: SprintStatus
    createdAt: string
    startedAt: string | null
    completedAt: string | null
}

export interface UserSummary {
    id: string
    firstName: string | null
    lastName: string | null
    email: string | null
}

export interface Comment {
    id: string
    issueKey: string
    author: UserSummary | null
    text: string
    mentions: UserSummary[]
    createdAt: string
    editedAt: string | null
    canEdit: boolean
    canDelete: boolean
}

export interface FieldChange {
    field: string
    oldValue: string | null
    newValue: string | null
}

export type HistoryAction = 'CREATED' | 'UPDATED' | 'TRANSITIONED' | 'DELETED'

export interface HistoryEntry {
    id: string
    issueKey: string
    action: HistoryAction
    actor: UserSummary | null
    changes: FieldChange[]
    createdAt: string
}

export interface IssueSuggestion {
    key: string
    title: string
}

export interface EventCount {
    eventType: string
    count: number
}

export interface DailyActivity {
    day: string
    eventType: string
    count: number
}
