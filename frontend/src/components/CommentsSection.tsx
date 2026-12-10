import { useState } from 'react'
import type { FormEvent } from 'react'
import { getErrorMessage } from '../api/errors'
import { addComment, deleteComment, updateComment } from '../api/issues'
import { formatDateTime, personName } from '../issues/helpers'
import type { Comment } from '../types'

interface Props {
    issueKey: string
    comments: Comment[]
    canComment: boolean
    onChanged: () => Promise<void>
}

export default function CommentsSection({ issueKey, comments, canComment, onChanged }: Props) {
    const [text, setText] = useState('')
    const [editingId, setEditingId] = useState<string | null>(null)
    const [editText, setEditText] = useState('')
    const [error, setError] = useState('')
    const [busy, setBusy] = useState(false)

    async function run(action: () => Promise<unknown>): Promise<boolean> {
        setError('')
        setBusy(true)
        try {
            await action()
            await onChanged()
            return true
        } catch (err) {
            setError(getErrorMessage(err))
            return false
        } finally {
            setBusy(false)
        }
    }

    async function onAdd(e: FormEvent) {
        e.preventDefault()
        if (await run(() => addComment(issueKey, text.trim()))) setText('')
    }

    async function onSaveEdit(e: FormEvent) {
        e.preventDefault()
        if (editingId && (await run(() => updateComment(editingId, editText.trim())))) setEditingId(null)
    }

    function onDelete(comment: Comment) {
        if (!window.confirm('Delete this comment?')) return
        void run(() => deleteComment(comment.id))
    }

    return (
        <section className="panel stack" aria-label="Comments">
            <h2>Comments ({comments.length})</h2>
            {error && <p className="error">{error}</p>}
            {comments.length === 0 && <p className="muted">No comments yet</p>}
            <ul className="plain-list">
                {comments.map((c) => (
                    <li key={c.id} className="comment">
                        <p className="comment-meta">
                            <strong>{personName(c.author)}</strong>
                            <span className="muted">
                                {' '}
                                · {formatDateTime(c.createdAt)}
                                {c.editedAt && ' (edited)'}
                            </span>
                        </p>
                        {editingId === c.id ? (
                            <form className="stack" onSubmit={onSaveEdit}>
                                <textarea
                                    aria-label="Edit comment"
                                    rows={3}
                                    maxLength={2000}
                                    value={editText}
                                    onChange={(e) => setEditText(e.target.value)}
                                />
                                <div className="actions">
                                    <button type="submit" className="btn-small" disabled={busy || !editText.trim()}>
                                        Save
                                    </button>
                                    <button type="button" className="btn-secondary btn-small" onClick={() => setEditingId(null)}>
                                        Cancel
                                    </button>
                                </div>
                            </form>
                        ) : (
                            <p className="comment-text">{c.text}</p>
                        )}
                        {editingId !== c.id && (c.canEdit || c.canDelete) && (
                            <div className="actions">
                                {c.canEdit && (
                                    <button
                                        type="button"
                                        className="btn-secondary btn-small"
                                        onClick={() => {
                                            setEditingId(c.id)
                                            setEditText(c.text)
                                        }}
                                    >
                                        Edit
                                    </button>
                                )}
                                {c.canDelete && (
                                    <button
                                        type="button"
                                        className="btn-secondary btn-small"
                                        disabled={busy}
                                        onClick={() => onDelete(c)}
                                    >
                                        Delete
                                    </button>
                                )}
                            </div>
                        )}
                    </li>
                ))}
            </ul>
            {canComment && (
                <form className="stack" onSubmit={onAdd}>
                    <label htmlFor="new-comment">Add a comment</label>
                    <textarea
                        id="new-comment"
                        rows={3}
                        maxLength={2000}
                        placeholder="Mention someone with @their@email.com"
                        value={text}
                        onChange={(e) => setText(e.target.value)}
                    />
                    <div className="actions">
                        <button type="submit" disabled={busy || !text.trim()}>
                            Comment
                        </button>
                    </div>
                </form>
            )}
        </section>
    )
}
