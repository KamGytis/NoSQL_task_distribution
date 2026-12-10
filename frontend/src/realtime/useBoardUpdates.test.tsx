import { act, renderHook } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { FakeWebSocket } from '../test/websocket'
import { boardSocketUrl, useBoardUpdates } from './useBoardUpdates'

const event = { projectId: 'p1', issueKey: 'DEMO-1', type: 'TRANSITIONED', actorId: 'u2' }

describe('useBoardUpdates', () => {
    beforeEach(() => vi.useFakeTimers())
    afterEach(() => vi.useRealTimers())

    it('builds the socket address from the page address', () => {
        expect(boardSocketUrl('p1', { protocol: 'http:', host: 'localhost:5173' })).toBe(
            'ws://localhost:5173/api/v1/projects/p1/board/live',
        )
        expect(boardSocketUrl('p1', { protocol: 'https:', host: 'tracker.example' })).toBe(
            'wss://tracker.example/api/v1/projects/p1/board/live',
        )
    })

    it('reports the connection status and calls back once per burst of events', () => {
        const onChange = vi.fn()
        const { result } = renderHook(() => useBoardUpdates('p1', onChange))
        expect(result.current).toBe('connecting')

        act(() => FakeWebSocket.last.open())
        expect(result.current).toBe('live')

        act(() => {
            FakeWebSocket.last.send(event)
            FakeWebSocket.last.send({ ...event, issueKey: 'DEMO-2' })
        })
        expect(onChange).not.toHaveBeenCalled()
        act(() => vi.advanceTimersByTime(300))

        expect(onChange).toHaveBeenCalledTimes(1)
        expect(onChange.mock.calls[0][0]).toHaveLength(2)
    })

    it('reconnects after a drop and catches up on what it missed', () => {
        const onChange = vi.fn()
        const { result } = renderHook(() => useBoardUpdates('p1', onChange))
        act(() => FakeWebSocket.last.open())

        act(() => FakeWebSocket.last.drop())
        expect(result.current).toBe('offline')

        act(() => vi.advanceTimersByTime(1_000))
        expect(FakeWebSocket.instances).toHaveLength(2)
        act(() => FakeWebSocket.last.open())

        expect(result.current).toBe('live')
        expect(onChange).toHaveBeenCalledTimes(1)
    })

    it('closes the connection when the page goes away', () => {
        const { unmount } = renderHook(() => useBoardUpdates('p1', vi.fn()))

        unmount()

        expect(FakeWebSocket.last.closed).toBe(true)
        act(() => vi.advanceTimersByTime(60_000))
        expect(FakeWebSocket.instances).toHaveLength(1)
    })
})
