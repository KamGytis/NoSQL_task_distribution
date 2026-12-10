import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import * as projectsApi from '../api/projects'
import { AuthContext } from '../auth/AuthContext'
import type { AuthContextValue } from '../auth/AuthContext'
import { makeProject } from '../test/fixtures'
import type { ProjectRole } from '../types'
import ProjectSettings from './ProjectSettings'

vi.mock('../api/projects')

function renderPage(userId = 'u1') {
    const auth: AuthContextValue = {
        user: { id: userId, firstName: 'Alice', lastName: 'Admin', email: 'alice@test.lt', dateOfBirth: '2000-05-14', createdAt: '' },
        loading: false,
        login: vi.fn(),
        register: vi.fn(),
        logout: vi.fn(),
    }
    render(
        <AuthContext.Provider value={auth}>
            <MemoryRouter initialEntries={['/projects/p1/settings']}>
                <Routes>
                    <Route path="/projects/:id/settings" element={<ProjectSettings />} />
                    <Route path="/" element={<h1>Home</h1>} />
                </Routes>
            </MemoryRouter>
        </AuthContext.Provider>,
    )
    return userEvent.setup()
}

const asRole = (role: ProjectRole) => vi.mocked(projectsApi.getProject).mockResolvedValue(makeProject(role))

describe('Project settings page', () => {
    beforeEach(() => {
        vi.resetAllMocks()
        asRole('ADMIN')
    })

    it('shows details and members to an admin with all controls', async () => {
        renderPage()

        expect(await screen.findByLabelText('Name')).toHaveValue('Demo project')
        const members = screen.getByRole('region', { name: 'Members' })
        expect(within(members).getByText('Bob Builder')).toBeInTheDocument()
        expect(within(members).getByLabelText('Role of bob@test.lt')).toHaveValue('MEMBER')
        expect(within(members).getByRole('button', { name: 'Remove bob@test.lt' })).toBeInTheDocument()
        expect(within(members).queryByRole('button', { name: 'Remove alice@test.lt' })).not.toBeInTheDocument()
        expect(screen.getByRole('button', { name: 'Send invitation' })).toBeInTheDocument()
    })

    it('changes a member role', async () => {
        vi.mocked(projectsApi.changeMemberRole).mockResolvedValue(makeProject('ADMIN'))
        const ue = renderPage()

        await ue.selectOptions(await screen.findByLabelText('Role of bob@test.lt'), 'VIEWER')

        await waitFor(() => expect(projectsApi.changeMemberRole).toHaveBeenCalledWith('p1', 'u2', 'VIEWER'))
    })

    it('deletes the project only after the key is typed', async () => {
        vi.mocked(projectsApi.deleteProject).mockResolvedValue({} as never)
        const ue = renderPage()

        const remove = await screen.findByRole('button', { name: 'Delete project' })
        expect(remove).toBeDisabled()
        await ue.type(screen.getByLabelText('Type DEMO to confirm deletion'), 'DEMO')
        await ue.click(remove)

        await waitFor(() => expect(projectsApi.deleteProject).toHaveBeenCalledWith('p1'))
        expect(await screen.findByRole('heading', { name: 'Home' })).toBeInTheDocument()
    })

    it('is read only for members, who can only leave', async () => {
        asRole('MEMBER')
        renderPage('u2')

        expect(await screen.findByLabelText('Name')).toBeDisabled()
        expect(screen.getByText('Only project admins can edit these details.')).toBeInTheDocument()
        expect(screen.queryByRole('button', { name: 'Send invitation' })).not.toBeInTheDocument()
        expect(screen.queryByRole('button', { name: 'Delete project' })).not.toBeInTheDocument()
        expect(screen.getByRole('button', { name: 'Leave project' })).toBeInTheDocument()
    })
})
