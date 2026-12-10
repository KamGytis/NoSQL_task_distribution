import { api } from './client'
import type { DailyActivity, EventCount } from '../types'

export interface DateRange {
    from: string
    to: string
}

export const getEventCounts = (projectId: string, range: DateRange) =>
    api.get<EventCount[]>(`/projects/${projectId}/reports/events`, { params: range }).then((r) => r.data)

export const getDailyActivity = (projectId: string, range: DateRange) =>
    api.get<DailyActivity[]>(`/projects/${projectId}/reports/activity`, { params: range }).then((r) => r.data)
