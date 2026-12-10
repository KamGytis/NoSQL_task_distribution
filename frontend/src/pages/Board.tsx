import { useCallback, useEffect, useId, useState } from 'react'
import type { DragEvent, FormEvent } from 'react'
import { Link, useParams } from 'react-router-dom'
import { getErrorMessage } from '../api/errors'
import { createIssue, getBoard, transitionIssue } from '../api/issues'
import LiveBadge from '../components/LiveBadge'
import ProjectNav from '../components/ProjectNav'
import { hasRole, statusLabel } from '../issues/helpers'
import { useBoardUpdates } from '../realtime/useBoardUpdates'
import type { Board as BoardData, BoardColumn, Issue, IssueStatus } from '../types'

function statusOf(err: unknown): number | undefined {
    return (err as { response?: { status?: number } }).response?.status
}

export default function Board() {
    const { id } = useParams()
    const formId = useId()
    const [board, setBoard] = useState<BoardData | null>(null)
    const [loadError, setLoadError] = useState<{ notFound: boolean; message: string } | null>(null)
    const [error, setError] = useState('')
    const [busyKey, setBusyKey] = useState<string | null>(null)
    const [dragging, setDragging] = useState<Issue | null>(null)
    const [dropTarget, setDropTarget] = useState<IssueStatus | null>(null)

    const [showForm, setShowForm] = useState(false)
    const [title, setTitle] = useState('')
    const [description, setDescription] = useState('')
    const [creating, setCreating] = useState(false)

    const load = useCallback(async () => {
        if (!id) return
        try {
            setBoard(await getBoard(id))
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
    if (!board) return <p className="muted">Loading...</p>

    const canEdit = hasRole(board.myRole, 'MEMBER')

    async function move(issue: Issue, to: IssueStatus) {
        setError('')
        setBusyKey(issue.key)
        try {
            await transitionIssue(issue.key, to)
        } catch (err) {
            setError(getErrorMessage(err))
        } finally {
            setBusyKey(null)
            await load()
        }
    }

    function columnOf(issue: Issue): BoardColumn | undefined {
        return board?.columns.find((c) => c.status === issue.status)
    }

    function canDrop(target: IssueStatus): boolean {
        return dragging != null && (columnOf(dragging)?.movesTo.includes(target) ?? false)
    }

    function onDragOver(e: DragEvent, target: IssueStatus) {
        if (!canDrop(target)) return
        e.preventDefault()
        setDropTarget(target)
    }

    function onDrop(e: DragEvent, target: IssueStatus) {
        e.preventDefault()
        const issue = dragging
        setDragging(null)
        setDropTarget(null)
        if (issue && canDrop(target)) void move(issue, target)
    }

    async function onCreate(e: FormEvent) {
        e.preventDefault()
        setError('')
        setCreating(true)
        try {
            await createIssue(id!, { title: title.trim(), description: description.trim() || null })
            setTitle('')
            setDescription('')
            setShowForm(false)
            await load()
        } catch (err) {
            setError(getErrorMessage(err))
        } finally {
            setCreating(false)
        }
    }

    return (
        <div className="stack-lg">
            <ProjectNav projectId={id} projectKey={board.projectKey} projectName={board.projectName} />

            <div className="page-header">
                <h1>
                    Board <LiveBadge status={live} />
                </h1>
                {canEdit && (
                    <button type="button" onClick={() => setShowForm((open) => !open)}>
                        {showForm ? 'Cancel' : 'New issue'}
                    </button>
                )}
            </div>

            {showForm && (
                <form className="panel stack" onSubmit={onCreate}>
                    <h2>Create an issue</h2>
                    <div className="field">
                        <label htmlFor={`${formId}-title`}>Title</label>
                        <input
                            id={`${formId}-title`}
                            value={title}
                            maxLength={150}
                            required
                            onChange={(e) => setTitle(e.target.value)}
                        />
                    </div>
                    <div className="field">
                        <label htmlFor={`${formId}-description`}>Description</label>
                        <textarea
                            id={`${formId}-description`}
                            rows={3}
                            maxLength={2000}
                            value={description}
                            onChange={(e) => setDescription(e.target.value)}
                        />
                    </div>
                    <div className="actions">
                        <button type="submit" disabled={creating || !title.trim()}>
                            Create issue
                        </button>
                    </div>
                </form>
            )}

            {error && <p className="error">{error}</p>}
            {!canEdit && <p className="hint">You have read-only access to this project.</p>}

            <div className="board">
                {board.columns.map((column) => (
                    <section
                        key={column.status}
                        aria-label={column.title}
                        className={dropTarget === column.status ? 'board-column drop-target' : 'board-column'}
                        onDragOver={(e) => onDragOver(e, column.status)}
                        onDragLeave={() => setDropTarget(null)}
                        onDrop={(e) => onDrop(e, column.status)}
                    >
                        <header className="board-column-header">
                            <h2>{column.title}</h2>
                            <span className="count">{column.count}</span>
                        </header>
                        {column.issues.length === 0 && <p className="muted board-empty">No issues</p>}
                        <ul className="plain-list">
                            {column.issues.map((issue) => (
                                <li
                                    key={issue.id}
                                    className="issue-card"
                                    draggable={canEdit && busyKey === null}
                                    onDragStart={() => setDragging(issue)}
                                    onDragEnd={() => {
                                        setDragging(null)
                                        setDropTarget(null)
                                    }}
                                >
                                    <Link to={`/issues/${issue.key}`} className="issue-key">
                                        {issue.key}
                                    </Link>
                                    <Link to={`/issues/${issue.key}`} className="issue-title">
                                        {issue.title}
                                    </Link>
                                    {canEdit && (
                                        <div className="actions">
                                            {column.movesTo.map((to) => (
                                                <button
                                                    key={to}
                                                    type="button"
                                                    className="btn-secondary btn-small"
                                                    disabled={busyKey !== null}
                                                    aria-label={`Move ${issue.key} to ${statusLabel(to)}`}
                                                    onClick={() => void move(issue, to)}
                                                >
                                                    → {statusLabel(to)}
                                                </button>
                                            ))}
                                        </div>
                                    )}
                                </li>
                            ))}
                        </ul>
                    </section>
                ))}
            </div>
        </div>
    )
}
