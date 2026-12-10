import { describe, expect, it } from 'vitest'
import { formatDate, todayIso } from './dates'

describe('dates', () => {
    it('gives today as a local ISO date', () => {
        expect(todayIso(new Date(2026, 0, 5, 23, 30))).toBe('2026-01-05')
    })

    it('formats a date of birth without shifting the day', () => {
        expect(formatDate('2000-05-14', 'en-US')).toBe('May 14, 2000')
        expect(formatDate('2000-01-01', 'en-US')).toBe('January 1, 2000')
    })
})
