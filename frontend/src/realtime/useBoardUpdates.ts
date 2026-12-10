import { useEffect, useRef, useState } from 'react'

export type LiveStatus = 'connecting' | 'live' | 'offline'

export interface BoardEvent {
    projectId: string
    issueKey: string | null
    type: string
    actorId: string
}

const RETRY_MS = [1_000, 2_000, 5_000, 10_000, 30_000]
const BATCH_MS = 250

export function boardSocketUrl(projectId: string, location: Pick<Location, 'protocol' | 'host'> = window.location) {
    const scheme = location.protocol === 'https:' ? 'wss' : 'ws'
    return `${scheme}://${location.host}/api/v1/projects/${projectId}/board/live`
}

/**
 * Listens for changes to a project's issues made by anyone, and calls onChange once per burst of
 * events. Reconnects with a growing delay when the connection drops, and calls onChange after a
 * reconnect too, since events may have been missed while offline.
 */
export function useBoardUpdates(projectId: string | undefined, onChange: (events: BoardEvent[]) => void): LiveStatus {
    const [status, setStatus] = useState<LiveStatus>('connecting')
    const callback = useRef(onChange)

    useEffect(() => {
        callback.current = onChange
    }, [onChange])

    useEffect(() => {
        if (!projectId) return
        let socket: WebSocket | null = null
        let retry = 0
        let retryTimer: number | undefined
        let batchTimer: number | undefined
        let pending: BoardEvent[] = []
        let stopped = false
        let connectedBefore = false

        function flush() {
            const events = pending
            pending = []
            batchTimer = undefined
            callback.current(events)
        }

        function connect() {
            socket = new WebSocket(boardSocketUrl(projectId!))
            socket.onopen = () => {
                retry = 0
                setStatus('live')
                if (connectedBefore) flush()
                connectedBefore = true
            }
            socket.onmessage = (message) => {
                try {
                    pending.push(JSON.parse(String(message.data)) as BoardEvent)
                } catch {
                    return
                }
                batchTimer ??= window.setTimeout(flush, BATCH_MS)
            }
            socket.onclose = () => {
                if (stopped) return
                setStatus('offline')
                retryTimer = window.setTimeout(() => {
                    setStatus('connecting')
                    connect()
                }, RETRY_MS[Math.min(retry++, RETRY_MS.length - 1)])
            }
        }

        connect()
        return () => {
            stopped = true
            window.clearTimeout(retryTimer)
            window.clearTimeout(batchTimer)
            socket?.close()
        }
    }, [projectId])

    return status
}
