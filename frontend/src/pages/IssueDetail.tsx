import { useCallback, useEffect, useState } from 'react'
import type { FormEvent } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { getErrorMessage } from '../api/errors'
import {
    assignIssue,
    deleteIssue,
    getIssue,
    getIssueHistory,
    listComments,
    transitionIssue,
    unassignIssue,
    updateIssue,
} from '../api/issues'
import { getProject } from '../api/projects'
import CommentsSection from '../components/CommentsSection'
import HistoryList from '../components/HistoryList'
import ProjectNav from '../components/ProjectNav'
import StatusBadge from '../components/StatusBadge'
import { formatDateTime, hasRole, nextStatuses, statusLabel } from '../issues/helpers'
import { memberName } from '../projects/helpers'
import type { Comment, HistoryEntry, Issue, IssueStatus, Project } from '../types'

function statusOf(err: unknown): number | undefined {
    return (err as { response?: { status?: number } }).response?.status
}

export default function IssueDetail() {
    const { key } = useParams()
    const navigate = useNavigate()
    const [issue, setIssue] = useState<Issue | null>(null)
    const [project, setProject] = useState<Project | null>(null)
    const [comments, setComments] = useState<Comment[]>([])
    const [history, setHistory] = useState<HistoryEntry[]>([])
    const [loadError, setLoadError] = useState<{ notFound: boolean; message: string } | null>(null)
    const [error, setError] = useState('')
    const [busy, setBusy] = useState(false)

    const [editing, setEditing] = useState(false)
    const [title, setTitle] = useState('')
    const [description, setDescription] = useState('')

    const loadActivity = useCallback(async () => {
        if (!key) return
        const [loadedComments, loadedHistory] = await Promise.all([listComments(key), getIssueHistory(key)])
        setComments(loadedComments)
        setHistory(loadedHistory)
    }, [key])

    const load = useCallback(async () => {
        if (!key) return
        try {
            const loadedIssue = await getIssue(key)
            const [loadedProject] = await Promise.all([getProject(loadedIssue.projectId), loadActivity()])
            setIssue(loadedIssue)
            setProject(loadedProject)
            setLoadError(null)
        } catch (err) {
            setLoadError({ notFound: statusOf(err) === 404, message: getErrorMessage(err) })
        }
    }, [key, loadActivity])

    useEffect(() => {
        // eslint-disable-next-line react-hooks/set-state-in-effect
        void load()
    }, [load])

    if (!key) return null
    if (loadError?.notFound) {
        return (
            <div className="stack">
                <h1>Issue not found</h1>
                <Link to="/">Back to projects</Link>
            </div>
        )
    }
    if (loadError) return <p className="error">{loadError.message}</p>
    if (!issue || !project) return <p className="muted">Loading...</p>

    const canEdit = hasRole(project.myRole, 'MEMBER')
    const isAdmin = hasRole(project.myRole, 'ADMIN')
    const assignee = project.members.find((m) => m.userId === issue.assigneeId)
    const reporter = project.members.find((m) => m.userId === issue.reporterId)

    async function run(action: () => Promise<unknown>): Promise<boolean> {
        setError('')
        setBusy(true)
        try {
            await action()
            return true
        } catch (err) {
            setError(getErrorMessage(err))
            return false
        } finally {
            await load()
            setBusy(false)
        }
    }

    function startEditing() {
        setTitle(issue!.title)
        setDescription(issue!.description ?? '')
        setEditing(true)
    }

    async function onSave(e: FormEvent) {
        e.preventDefault()
        const saved = await run(() =>
            updateIssue(key!, { title: title.trim(), description: description.trim() || null }),
        )
        if (saved) setEditing(false)
    }

    function onAssign(userId: string) {
        void run(() => (userId ? assignIssue(key!, userId) : unassignIssue(key!)))
    }

    function onTransition(status: IssueStatus) {
        void run(() => transitionIssue(key!, status))
    }

    async function onDelete() {
        if (!window.confirm(`Delete ${key}? This cannot be undone.`)) return
        setError('')
        try {
            await deleteIssue(key!)
            navigate(`/projects/${project!.id}/board`, { replace: true })
        } catch (err) {
            setError(getErrorMessage(err))
        }
    }

    return (
        <div className="stack-lg">
            <ProjectNav projectId={project.id} projectKey={project.key} projectName={project.name} />

            {error && <p className="error">{error}</p>}

            <div className="issue-layout">
                <div className="stack-lg">
                    <section className="panel stack" aria-label="Details">
                        <span className="issue-key">{issue.key}</span>
                        {editing ? (
                            <form className="stack" onSubmit={onSave}>
                                <div className="field">
                                    <label htmlFor="issue-title">Title</label>
                                    <input
                                        id="issue-title"
                                        value={title}
                                        maxLength={150}
                                        required
                                        onChange={(e) => setTitle(e.target.value)}
                                    />
                                </div>
                                <div className="field">
                                    <label htmlFor="issue-description">Description</label>
                                    <textarea
                                        id="issue-description"
                                        rows={6}
                                        maxLength={2000}
                                        value={description}
                                        onChange={(e) => setDescription(e.target.value)}
                                    />
                                </div>
                                <div className="actions">
                                    <button type="submit" disabled={busy || !title.trim()}>
                                        Save
                                    </button>
                                    <button type="button" className="btn-secondary" onClick={() => setEditing(false)}>
                                        Cancel
                                    </button>
                                </div>
                            </form>
                        ) : (
                            <>
                                <div className="page-header">
                                    <h1>{issue.title}</h1>
                                    {canEdit && (
                                        <button type="button" className="btn-secondary btn-small" onClick={startEditing}>
                                            Edit issue
                                        </button>
                                    )}
                                </div>
                                {issue.description ? (
                                    <p className="issue-description">{issue.description}</p>
                                ) : (
                                    <p className="muted">No description</p>
                                )}
                            </>
                        )}
                    </section>

                    <CommentsSection
                        issueKey={issue.key}
                        comments={comments}
                        canComment={canEdit}
                        onChanged={loadActivity}
                    />

                    <section className="panel" aria-label="History">
                        <h2>History</h2>
                        <HistoryList entries={history} />
                    </section>
                </div>

                <aside className="panel side-panel">
                    <dl>
                        <div>
                            <dt>Status</dt>
                            <dd className="stack">
                                <StatusBadge status={issue.status} />
                                {canEdit && (
                                    <div className="actions">
                                        {nextStatuses(issue.status).map((s) => (
                                            <button
                                                key={s}
                                                type="button"
                                                className="btn-secondary btn-small"
                                                disabled={busy}
                                                onClick={() => onTransition(s)}
                                            >
                                                → {statusLabel(s)}
                                            </button>
                                        ))}
                                    </div>
                                )}
                            </dd>
                        </div>
                        <div>
                            <dt>
                                <label htmlFor="issue-assignee">Assignee</label>
                            </dt>
                            <dd>
                                {canEdit ? (
                                    <select
                                        id="issue-assignee"
                                        value={issue.assigneeId ?? ''}
                                        disabled={busy}
                                        onChange={(e) => onAssign(e.target.value)}
                                    >
                                        <option value="">Unassigned</option>
                                        {project.members.map((m) => (
                                            <option key={m.userId} value={m.userId}>
                                                {memberName(m)}
                                            </option>
                                        ))}
                                    </select>
                                ) : (
                                    assignee ? memberName(assignee) : 'Unassigned'
                                )}
                            </dd>
                        </div>
                        <div>
                            <dt>Reporter</dt>
                            <dd>
                                {reporter ? memberName(reporter) : 'Former member'}
                            </dd>
                        </div>
                        <div>
                            <dt>Created</dt>
                            <dd>{formatDateTime(issue.createdAt)}</dd>
                        </div>
                        <div>
                            <dt>Sprint</dt>
                            <dd>
                                <Link to={`/projects/${project.id}/backlog`}>
                                    {issue.sprintId ? 'In a sprint' : 'Backlog'}
                                </Link>
                            </dd>
                        </div>
                    </dl>
                    {isAdmin && (
                        <button type="button" className="btn-danger btn-small delete-issue" onClick={() => void onDelete()}>
                            Delete issue
                        </button>
                    )}
                </aside>
            </div>
        </div>
    )
}
