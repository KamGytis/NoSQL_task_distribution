import type { LiveStatus } from '../realtime/useBoardUpdates'

const TEXT: Record<LiveStatus, { label: string; title: string }> = {
    live: { label: 'Live', title: 'Changes by others appear automatically' },
    connecting: { label: 'Connecting', title: 'Connecting for live updates' },
    offline: { label: 'Offline', title: 'Live updates paused, reconnecting. Reload to see the latest changes.' },
}

export default function LiveBadge({ status }: { status: LiveStatus }) {
    return (
        <span className={`live-badge live-${status}`} title={TEXT[status].title} role="status">
            <span className="live-dot" aria-hidden="true" />
            {TEXT[status].label}
        </span>
    )
}
