import type { Board, Comment, HistoryEntry, Invitation, Issue, IssueStatus, Project, ProjectRole, Sprint, User } from '../types'

export const jonas: User = {
    id: '1',
    firstName: 'Jonas',
    lastName: 'Jonaitis',
    email: 'jonas@test.lt',
    dateOfBirth: '2000-05-14',
    createdAt: '2026-01-01T00:00:00Z',
}

/** Alice (u1) is the admin and Bob (u2) a member. myRole is the role of whoever is looking. */
export function makeProject(myRole: ProjectRole = 'ADMIN'): Project {
    return {
        id: 'p1',
        key: 'DEMO',
        name: 'Demo project',
        description: 'First project',
        leadId: 'u1',
        members: [
            { userId: 'u1', firstName: 'Alice', lastName: 'Admin', email: 'alice@test.lt', role: 'ADMIN' },
            { userId: 'u2', firstName: 'Bob', lastName: 'Builder', email: 'bob@test.lt', role: 'MEMBER' },
        ],
        myRole,
        createdAt: '2026-01-01T00:00:00Z',
    }
}

export const pendingInvitation: Invitation = {
    id: 'i1',
    projectId: 'p9',
    projectName: 'Shared project',
    role: 'VIEWER',
    status: 'PENDING',
    invitedByName: 'Anna Admin',
    createdAt: '2026-01-02T00:00:00Z',
}
export function makeIssue(overrides: Partial<Issue> = {}): Issue {
    return {
        id: 'is1',
        key: 'DEMO-1',
        projectId: 'p1',
        title: 'Fix the login page',
        description: 'It breaks on mobile',
        status: 'TODO',
        reporterId: 'u1',
        assigneeId: null,
        createdAt: '2026-01-03T00:00:00Z',
        sprintId: null,
        ...overrides,
    }
}

export function makeBoard(myRole: ProjectRole = 'MEMBER', issues: Issue[] = [makeIssue()]): Board {
    const column = (status: IssueStatus, title: string, movesTo: IssueStatus[]) => {
        const inColumn = issues.filter((i) => i.status === status)
        return { status, title, movesTo, count: inColumn.length, issues: inColumn }
    }
    return {
        projectId: 'p1',
        projectKey: 'DEMO',
        projectName: 'Demo project',
        myRole,
        columns: [
            column('TODO', 'To do', ['IN_PROGRESS']),
            column('IN_PROGRESS', 'In progress', ['TODO', 'DONE']),
            column('DONE', 'Done', ['IN_PROGRESS']),
        ],
    }
}

export function makeSprint(overrides: Partial<Sprint> = {}): Sprint {
    return {
        id: 's1',
        projectId: 'p1',
        name: 'Sprint 1',
        status: 'PLANNED',
        createdAt: '2026-01-04T00:00:00Z',
        startedAt: null,
        completedAt: null,
        ...overrides,
    }
}

export function makeComment(overrides: Partial<Comment> = {}): Comment {
    return {
        id: 'c1',
        issueKey: 'DEMO-1',
        author: { id: 'u2', firstName: 'Bob', lastName: 'Builder', email: 'bob@test.lt' },
        text: 'I can reproduce this',
        mentions: [],
        createdAt: '2026-01-05T10:00:00Z',
        editedAt: null,
        canEdit: true,
        canDelete: true,
        ...overrides,
    }
}

export function makeHistoryEntry(overrides: Partial<HistoryEntry> = {}): HistoryEntry {
    return {
        id: 'h1',
        issueKey: 'DEMO-1',
        action: 'TRANSITIONED',
        actor: { id: 'u1', firstName: 'Alice', lastName: 'Admin', email: 'alice@test.lt' },
        changes: [{ field: 'status', oldValue: 'TODO', newValue: 'IN_PROGRESS' }],
        createdAt: '2026-01-05T11:00:00Z',
        ...overrides,
    }
}
