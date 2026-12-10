import { api } from './client'
import type { Issue, IssueSuggestion } from '../types'

export const SEARCH_PAGE_SIZE = 20

export const searchIssues = (projectId: string, q: string, page = 0) =>
    api
        .get<Issue[]>(`/projects/${projectId}/search`, { params: { q, page, size: SEARCH_PAGE_SIZE } })
        .then((r) => r.data)

export const suggestIssues = (projectId: string, q: string) =>
    api
        .get<IssueSuggestion[]>(`/projects/${projectId}/suggest`, { params: { q, size: 8 } })
        .then((r) => r.data)
