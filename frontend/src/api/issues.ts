import { api } from './client'
import type { Board, Issue, IssuePayload, IssueStatus } from '../types'

export const getBoard = (projectId: string) =>
    api.get<Board>(`/projects/${projectId}/board`).then((r) => r.data)

export const createIssue = (projectId: string, payload: IssuePayload) =>
    api.post<Issue>(`/projects/${projectId}/issues`, payload).then((r) => r.data)

export const transitionIssue = (key: string, status: IssueStatus) =>
    api.post<Issue>(`/issues/${key}/transition`, { status }).then((r) => r.data)
