import { api } from './client'
import type { Board, Comment, HistoryEntry, Issue, IssuePayload, IssueStatus } from '../types'

export const getBoard = (projectId: string) =>
    api.get<Board>(`/projects/${projectId}/board`).then((r) => r.data)

export const createIssue = (projectId: string, payload: IssuePayload) =>
    api.post<Issue>(`/projects/${projectId}/issues`, payload).then((r) => r.data)

export const transitionIssue = (key: string, status: IssueStatus) =>
    api.post<Issue>(`/issues/${key}/transition`, { status }).then((r) => r.data)

export const getIssue = (key: string) => api.get<Issue>(`/issues/${key}`).then((r) => r.data)

export const updateIssue = (key: string, payload: IssuePayload) =>
    api.put<Issue>(`/issues/${key}`, payload).then((r) => r.data)

export const deleteIssue = (key: string) => api.delete(`/issues/${key}`)

export const assignIssue = (key: string, assigneeId: string) =>
    api.put<Issue>(`/issues/${key}/assignee`, { assigneeId }).then((r) => r.data)

export const unassignIssue = (key: string) => api.delete<Issue>(`/issues/${key}/assignee`).then((r) => r.data)

export const listComments = (key: string) => api.get<Comment[]>(`/issues/${key}/comments`).then((r) => r.data)

export const addComment = (key: string, text: string) =>
    api.post<Comment>(`/issues/${key}/comments`, { text }).then((r) => r.data)

export const updateComment = (id: string, text: string) =>
    api.put<Comment>(`/comments/${id}`, { text }).then((r) => r.data)

export const deleteComment = (id: string) => api.delete(`/comments/${id}`)

export const getIssueHistory = (key: string) =>
    api.get<HistoryEntry[]>(`/issues/${key}/history`).then((r) => r.data)
