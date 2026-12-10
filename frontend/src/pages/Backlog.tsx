import { useCallback, useEffect, useState } from 'react'
import type { FormEvent } from 'react'
import { Link, useParams } from 'react-router-dom'
import { getErrorMessage } from '../api/errors'
import { getProject } from '../api/projects'
import {
    assignToSprint,
    completeSprint,
    createSprint,
    getBacklog,
    getSprintIssues,
    listSprints,
    moveToBacklog,
    startSprint,
} from '../api/sprints'
import LiveBadge from '../components/LiveBadge'
import ProjectNav from '../components/ProjectNav'
import StatusBadge from '../components/StatusBadge'
import { hasRole } from '../issues/helpers'
import { useBoardUpdates } from '../realtime/useBoardUpdates'
import type { Issue, Project, Sprint } from '../types'

const BACKLOG = ''

interface SprintWithIssues {
    sprint: Sprint
    issues: Issue[]
}

function statusOf(err: unknown): number | undefined {
    return (err as { response?: { status?: number } }).response?.status
}

/** Active sprint first, then planned sprints from oldest to newest. */
function bySprintOrder(a: Sprint, b: Sprint): number {
    if (a.status !== b.status) return a.status === 'ACTIVE' ? -1 : 1
    return a.createdAt.localeCompare(b.createdAt)
}

export default function Backlog() {
    const { id } = useParams()
    const [project, setProject] = useState<Project | null>(null)
    const [openSprints, setOpenSprints] = useState<SprintWithIssues[]>([])
    const [completed, setCompleted] = useState<Sprint[]>([])
    const [backlog, setBacklog] = useState<Issue[]>([])
    const [loadError, setLoadError] = useState<{ notFound: boolean; message: string } | null>(null)
    const [error, setError] = useState('')
    const [busy, setBusy] = useState(false)
    const [sprintName, setSprintName] = useState('')

    const load = useCallback(async () => {
        if (!id) return
        try {
            const [loadedProject, sprints, loadedBacklog] = await Promise.all([
                getProject(id),
                listSprints(id),
                getBacklog(id),
            ])
            const open = sprints.filter((s) => s.status !== 'COMPLETED').sort(bySprintOrder)
            const withIssues = await Promise.all(
                open.map(async (sprint) => ({ sprint, issues: await getSprintIssues(sprint.id) })),
            )
            setProject(loadedProject)
            setOpenSprints(withIssues)
            setCompleted(sprints.filter((s) => s.status === 'COMPLETED'))
            setBacklog(loadedBacklog)
            setLoadError(null)
        } catch (err) {
            setLoadError({ notFound: statusOf(err) === 404, message: getErrorMessage(err) })
        }
    }, [id])

    useEffect(() => {
        // eslint-disable-next-line react-hooks/set-state-in-effect
        void load()
    }, [load])

    const live = useBoardUpdates(id, () => void load())

    if (!id) return null
    if (loadError?.notFound) {
        return (
            <div className="stack">
                <h1>Project not found</h1>
                <Link to="/">Back to projects</Link>
            </div>
        )
    }
    if (loadError) return <p className="error">{loadError.message}</p>
    if (!project) return <p className="muted">Loading...</p>

    const canEdit = hasRole(project.myRole, 'MEMBER')
    const isAdmin = hasRole(project.myRole, 'ADMIN')
    const hasActive = openSprints.some((s) => s.sprint.status === 'ACTIVE')

    async function run(action: () => Promise<unknown>) {
        setError('')
        setBusy(true)
        try {
            await action()
        } catch (err) {
            setError(getErrorMessage(err))
        } finally {
            await load()
            setBusy(false)
        }
    }

    function onMove(issue: Issue, target: string) {
        void run(() => (target === BACKLOG ? moveToBacklog(issue.key) : assignToSprint(issue.key, target)))
    }

    async function onCreateSprint(e: FormEvent) {
        e.preventDefault()
        const name = sprintName.trim()
        if (!name) return
        await run(async () => {
            await createSprint(id!, name)
            setSprintName('')
        })
    }

    function onComplete(sprint: Sprint, unfinished: number) {
        const warning = unfinished > 0 ? ` ${unfinished} unfinished issue(s) will stay in it.` : ''
        if (!window.confirm(`Complete ${sprint.name}?${warning}`)) return
        void run(() => completeSprint(sprint.id))
    }

    function issueList(issues: Issue[], currentSprint: string) {
        if (issues.length === 0) return <p className="muted">No issues</p>
        return (
            <ul className="issue-rows">
                {issues.map((issue) => (
                    <li key={issue.id} className="issue-row">
                        <Link to={`/issues/${issue.key}`} className="issue-key">
                            {issue.key}
                        </Link>
                        <Link to={`/issues/${issue.key}`} className="issue-title">
                            {issue.title}
                        </Link>
                        <StatusBadge status={issue.status} />
                        {canEdit && (
                            <select
                                aria-label={`Move ${issue.key}`}
                                value={currentSprint}
                                disabled={busy}
                                onChange={(e) => onMove(issue, e.target.value)}
                            >
                                <option value={BACKLOG}>Backlog</option>
                                {openSprints.map(({ sprint }) => (
                                    <option key={sprint.id} value={sprint.id}>
                                        {sprint.name}
                                    </option>
                                ))}
                            </select>
                        )}
                    </li>
                ))}
            </ul>
        )
    }

    return (
        <div className="stack-lg">
            <ProjectNav projectId={id} projectKey={project.key} projectName={project.name} />
            <div className="page-header">
                <h1>
                    Backlog <LiveBadge status={live} />
                </h1>
            </div>

            {error && <p className="error">{error}</p>}

            {isAdmin && (
                <form className="panel form-row" onSubmit={onCreateSprint}>
                    <div className="field grow">
                        <label htmlFor="sprint-name">New sprint</label>
                        <input
                            id="sprint-name"
                            value={sprintName}
                            maxLength={100}
                            placeholder="Sprint 1"
                            onChange={(e) => setSprintName(e.target.value)}
                        />
                    </div>
                    <button type="submit" disabled={busy || !sprintName.trim()}>
                        Create sprint
                    </button>
                </form>
            )}

            {openSprints.map(({ sprint, issues }) => {
                const unfinished = issues.filter((i) => i.status !== 'DONE').length
                return (
                    <section
                        key={sprint.id}
                        aria-label={sprint.name}
                        className={sprint.status === 'ACTIVE' ? 'panel sprint-active' : 'panel'}
                    >
                        <div className="sprint-header">
                            <h2>
                                {sprint.name}
                                <span className="sprint-status">{sprint.status === 'ACTIVE' ? 'Active' : 'Planned'}</span>
                                <span className="count">{issues.length}</span>
                            </h2>
                            {isAdmin && sprint.status === 'PLANNED' && (
                                <button
                                    type="button"
                                    className="btn-small"
                                    disabled={busy || hasActive}
                                    title={hasActive ? 'Complete the active sprint first' : undefined}
                                    onClick={() => void run(() => startSprint(sprint.id))}
                                >
                                    Start sprint
                                </button>
                            )}
                            {isAdmin && sprint.status === 'ACTIVE' && (
                                <button
                                    type="button"
                                    className="btn-small"
                                    disabled={busy}
                                    onClick={() => onComplete(sprint, unfinished)}
                                >
                                    Complete sprint
                                </button>
                            )}
                        </div>
                        {issueList(issues, sprint.id)}
                    </section>
                )
            })}

            <section aria-label="Backlog" className="panel">
                <div className="sprint-header">
                    <h2>
                        Backlog <span className="count">{backlog.length}</span>
                    </h2>
                </div>
                {issueList(backlog, BACKLOG)}
            </section>

            {completed.length > 0 && (
                <section className="panel">
                    <h2>Completed sprints</h2>
                    <ul className="plain-list">
                        {completed.map((s) => (
                            <li key={s.id} className="muted">
                                {s.name}
                                {s.completedAt && ` (completed ${new Date(s.completedAt).toLocaleDateString()})`}
                            </li>
                        ))}
                    </ul>
                </section>
            )}
        </div>
    )
}
