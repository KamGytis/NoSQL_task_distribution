import { describe, expect, it } from 'vitest'
import { daysBetween, lastDays, niceTicks, toDayRows } from './helpers'

describe('report helpers', () => {
    it('builds a range that ends today and includes it', () => {
        expect(lastDays(7, new Date(2026, 2, 3))).toEqual({ from: '2026-02-25', to: '2026-03-03' })
    })

    it('lists every day in a range, both ends included', () => {
        expect(daysBetween('2026-12-30', '2027-01-02')).toEqual(['2026-12-30', '2026-12-31', '2027-01-01', '2027-01-02'])
    })

    it('fills missing days with zero and folds unknown types into Other', () => {
        const rows = toDayRows(
            [
                { day: '2026-01-01', eventType: 'ISSUE_CREATED', count: 2 },
                { day: '2026-01-03', eventType: 'ISSUE_CREATED', count: 1 },
                { day: '2026-01-03', eventType: 'SOMETHING_NEW', count: 4 },
            ],
            '2026-01-01',
            '2026-01-03',
        )
        expect(rows).toEqual([
            { day: '2026-01-01', counts: { ISSUE_CREATED: 2 }, total: 2 },
            { day: '2026-01-02', counts: {}, total: 0 },
            { day: '2026-01-03', counts: { ISSUE_CREATED: 1, OTHER: 4 }, total: 5 },
        ])
    })

    it('picks round axis ticks', () => {
        expect(niceTicks(8)).toEqual([0, 2, 4, 6, 8])
        expect(niceTicks(9)).toEqual([0, 5, 10])
        expect(niceTicks(0)).toEqual([0, 1])
    })
})
