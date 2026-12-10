import { useEffect, useState } from 'react'
import type { FormEvent } from 'react'
import { Link, useParams, useSearchParams } from 'react-router-dom'
import { getErrorMessage } from '../api/errors'
import { getProject } from '../api/projects'
import { SEARCH_PAGE_SIZE, searchIssues, suggestIssues } from '../api/search'
import ProjectNav from '../components/ProjectNav'
import StatusBadge from '../components/StatusBadge'
import type { Issue, IssueSuggestion, Project } from '../types'

const MIN_LENGTH = 2
const SUGGEST_DELAY_MS = 250

interface Results {
    query: string
    page: number
    issues: Issue[]
}

export default function Search() {
    const { id } = useParams()
    const [params, setParams] = useSearchParams()
    const query = params.get('q') ?? ''
    const page = Math.max(Number(params.get('page')) || 0, 0)

    const [project, setProject] = useState<Project | null>(null)
    const [text, setText] = useState(query)
    const [results, setResults] = useState<Results | null>(null)
    const [error, setError] = useState('')
    const [suggestions, setSuggestions] = useState<IssueSuggestion[]>([])
    const [suggestFor, setSuggestFor] = useState('')

    useEffect(() => {
        if (!id) return
        let cancelled = false
        getProject(id)
            .then((p) => !cancelled && setProject(p))
            .catch((err) => !cancelled && setError(getErrorMessage(err)))
        return () => {
            cancelled = true
        }
    }, [id])

    useEffect(() => {
        if (!id || query.trim().length < MIN_LENGTH) return
        let cancelled = false
        searchIssues(id, query.trim(), page)
            .then((issues) => {
                if (cancelled) return
                setResults({ query, page, issues })
                setError('')
            })
            .catch((err) => !cancelled && setError(getErrorMessage(err)))
        return () => {
            cancelled = true
        }
    }, [id, query, page])

    // Suggestions while typing, a moment after the last key press.
    useEffect(() => {
        const trimmed = text.trim()
        if (!id || trimmed.length < MIN_LENGTH || trimmed === query.trim()) return
        let cancelled = false
        const timer = window.setTimeout(() => {
            suggestIssues(id, trimmed)
                .then((found) => {
                    if (cancelled) return
                    setSuggestions(found)
                    setSuggestFor(trimmed)
                })
                .catch(() => {
                    // Suggestions are a convenience: a failure just shows none.
                })
        }, SUGGEST_DELAY_MS)
        return () => {
            cancelled = true
            window.clearTimeout(timer)
        }
    }, [id, text, query])

    if (!id) return null

    function onSubmit(e: FormEvent) {
        e.preventDefault()
        const trimmed = text.trim()
        setSuggestFor('')
        if (trimmed.length < MIN_LENGTH) {
            setError(`Type at least ${MIN_LENGTH} characters`)
            return
        }
        setError('')
        setParams({ q: trimmed })
    }

    function goToPage(next: number) {
        setParams(next > 0 ? { q: query, page: String(next) } : { q: query })
    }

    const showSuggestions = suggestFor !== '' && suggestFor === text.trim() && suggestions.length > 0
    const current = results && results.query === query && results.page === page ? results : null

    return (
        <div className="stack-lg">
            <ProjectNav projectId={id} projectKey={project?.key} projectName={project?.name} />
            <h1>Search</h1>

            <form className="search-form" role="search" onSubmit={onSubmit}>
                <div className="search-box">
                    <label htmlFor="search-input" className="visually-hidden">
                        Search issues
                    </label>
                    <input
                        id="search-input"
                        type="search"
                        value={text}
                        maxLength={200}
                        autoComplete="off"
                        placeholder="Search by key, title or description"
                        onChange={(e) => setText(e.target.value)}
                        onKeyDown={(e) => e.key === 'Escape' && setSuggestFor('')}
                    />
                    {showSuggestions && (
                        <ul className="suggestions" aria-label="Suggestions">
                            {suggestions.map((s) => (
                                <li key={s.key}>
                                    <Link to={`/issues/${s.key}`}>
                                        <span className="issue-key">{s.key}</span>
                                        <span>{s.title}</span>
                                    </Link>
                                </li>
                            ))}
                        </ul>
                    )}
                </div>
                <button type="submit">Search</button>
            </form>

            {error && <p className="error">{error}</p>}

            {query && !current && !error && <p className="muted">Searching...</p>}

            {current && (
                <section className="panel stack" aria-label="Results">
                    {current.issues.length === 0 ? (
                        <p className="muted">
                            {page === 0 ? `No issues match "${query}"` : 'No more results'}
                        </p>
                    ) : (
                        <ul className="issue-rows">
                            {current.issues.map((issue) => (
                                <li key={issue.id} className="issue-row">
                                    <Link to={`/issues/${issue.key}`} className="issue-key">
                                        {issue.key}
                                    </Link>
                                    <Link to={`/issues/${issue.key}`} className="issue-title">
                                        {issue.title}
                                    </Link>
                                    <StatusBadge status={issue.status} />
                                </li>
                            ))}
                        </ul>
                    )}
                    {(page > 0 || current.issues.length === SEARCH_PAGE_SIZE) && (
                        <div className="pager">
                            <button
                                type="button"
                                className="btn-secondary btn-small"
                                disabled={page === 0}
                                onClick={() => goToPage(page - 1)}
                            >
                                Previous
                            </button>
                            <span className="muted">Page {page + 1}</span>
                            <button
                                type="button"
                                className="btn-secondary btn-small"
                                disabled={current.issues.length < SEARCH_PAGE_SIZE}
                                onClick={() => goToPage(page + 1)}
                            >
                                Next
                            </button>
                        </div>
                    )}
                </section>
            )}
        </div>
    )
}
