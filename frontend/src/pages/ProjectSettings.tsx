import { useCallback, useEffect, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { getErrorMessage } from '../api/errors'
import { getProject } from '../api/projects'
import { useAuth } from '../auth/useAuth'
import DangerZone from '../components/DangerZone'
import InviteForm from '../components/InviteForm'
import MembersTable from '../components/MembersTable'
import ProjectDetailsForm from '../components/ProjectDetailsForm'
import ProjectNav from '../components/ProjectNav'
import type { Project } from '../types'

function statusOf(err: unknown): number | undefined {
    return (err as { response?: { status?: number } }).response?.status
}

export default function ProjectSettings() {
    const { id } = useParams()
    const { user } = useAuth()
    const navigate = useNavigate()
    const [project, setProject] = useState<Project | null>(null)
    const [loadError, setLoadError] = useState<{ notFound: boolean; message: string } | null>(null)

    const load = useCallback(async () => {
        if (!id) return
        try {
            setProject(await getProject(id))
            setLoadError(null)
        } catch (err) {
            setLoadError({ notFound: statusOf(err) === 404, message: getErrorMessage(err) })
        }
    }, [id])

    useEffect(() => {
        // eslint-disable-next-line react-hooks/set-state-in-effect
        void load()
    }, [load])

    if (loadError?.notFound) {
        return (
            <div className="stack">
                <h1>Project not found</h1>
                <Link to="/">Back to projects</Link>
            </div>
        )
    }
    if (loadError) return <p className="error">{loadError.message}</p>
    if (!project || !user) return <p className="muted">Loading...</p>

    const isAdmin = project.myRole === 'ADMIN'

    return (
        <div className="stack-lg">
            <ProjectNav projectId={project.id} projectKey={project.key} projectName={project.name} />
            <h1>Project settings</h1>

            <section className="panel" aria-label="Details">
                <h2>Details</h2>
                <ProjectDetailsForm key={project.id} project={project} canEdit={isAdmin} onSaved={setProject} />
            </section>

            <section className="panel stack" aria-label="Members">
                <h2>Members</h2>
                <MembersTable
                    project={project}
                    currentUserId={user.id}
                    canManage={isAdmin}
                    onProject={setProject}
                    onMembersChanged={() => void load()}
                />
                {isAdmin && <InviteForm projectId={project.id} />}
            </section>

            <section className="panel danger-panel" aria-label="Danger zone">
                <h2>{isAdmin ? 'Danger zone' : 'Leave'}</h2>
                <DangerZone
                    project={project}
                    currentUserId={user.id}
                    isAdmin={isAdmin}
                    onGone={() => navigate('/', { replace: true })}
                />
            </section>
        </div>
    )
}
