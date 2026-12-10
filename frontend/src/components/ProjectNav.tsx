import { NavLink } from 'react-router-dom'

interface Props {
    projectId: string
    projectKey?: string
    projectName?: string
}

const TABS = [
    { to: 'board', label: 'Board' },
    { to: 'backlog', label: 'Backlog' },
    { to: 'search', label: 'Search' },
    { to: 'reports', label: 'Reports' },
    { to: 'settings', label: 'Settings' },
]

export default function ProjectNav({ projectId, projectKey, projectName }: Props) {
    return (
        <div className="project-nav">
            <div className="project-nav-title">
                <NavLink to="/" className="muted">
                    Projects
                </NavLink>
                {projectName && (
                    <>
                        <span className="muted">/</span>
                        {projectKey && <span className="project-key">{projectKey}</span>}
                        <strong>{projectName}</strong>
                    </>
                )}
            </div>
            <nav className="tabs" aria-label="Project">
                {TABS.map((tab) => (
                    <NavLink
                        key={tab.to}
                        to={`/projects/${projectId}/${tab.to}`}
                        className={({ isActive }) => (isActive ? 'tab active' : 'tab')}
                    >
                        {tab.label}
                    </NavLink>
                ))}
            </nav>
        </div>
    )
}
