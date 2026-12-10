import { api } from './client'
import type { Issue, Sprint } from '../types'

export const listSprints = (projectId: string) =>
    api.get<Sprint[]>(`/projects/${projectId}/sprints`).then((r) => r.data)

export const createSprint = (projectId: string, name: string) =>
    api.post<Sprint>(`/projects/${projectId}/sprints`, { name }).then((r) => r.data)

export const getBacklog = (projectId: string) =>
    api.get<Issue[]>(`/projects/${projectId}/backlog`).then((r) => r.data)

export const getSprintIssues = (sprintId: string) =>
    api.get<Issue[]>(`/sprints/${sprintId}/issues`).then((r) => r.data)

export const assignToSprint = (key: string, sprintId: string) =>
    api.put<Issue>(`/issues/${key}/sprint`, { sprintId }).then((r) => r.data)

export const moveToBacklog = (key: string) => api.delete<Issue>(`/issues/${key}/sprint`).then((r) => r.data)

export const startSprint = (sprintId: string) =>
    api.post<Sprint>(`/sprints/${sprintId}/start`).then((r) => r.data)

export const completeSprint = (sprintId: string) =>
    api.post<Sprint>(`/sprints/${sprintId}/complete`).then((r) => r.data)
