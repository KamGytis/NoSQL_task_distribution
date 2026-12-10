import { act, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import * as issuesApi from '../api/issues'
import { makeAxiosError } from '../test/axiosError'
import { makeBoard, makeIssue } from '../test/fixtures'
import { FakeWebSocket } from '../test/websocket'
import Board from './Board'

vi.mock('../api/issues')

function renderPage() {
    render(
        <MemoryRouter initialEntries={['/projects/p1/board']}>
            <Routes>
                <Route path="/projects/:id/board" element={<Board />} />
            </Routes>
        </MemoryRouter>,
    )
    return userEvent.setup()
}

describe('Board page', () => {
    beforeEach(() => {
        vi.resetAllMocks()
        vi.mocked(issuesApi.getBoard).mockResolvedValue(makeBoard())
    })

    it('shows the three columns with their issues and counts', async () => {
        renderPage()

        const todo = await screen.findByRole('region', { name: 'To do' })
        expect(within(todo).getByText('DEMO-1')).toBeInTheDocument()
        expect(within(todo).getByText('Fix the login page')).toBeInTheDocument()
        expect(within(todo).getByText('1')).toBeInTheDocument()
        expect(within(screen.getByRole('region', { name: 'Done' })).getByText('No issues')).toBeInTheDocument()
        expect(screen.getByText('Demo project')).toBeInTheDocument()
    })

    it('moves an issue to an allowed column and reloads the board', async () => {
        vi.mocked(issuesApi.transitionIssue).mockResolvedValue(makeIssue({ status: 'IN_PROGRESS' }))
        const ue = renderPage()

        await ue.click(await screen.findByRole('button', { name: 'Move DEMO-1 to In progress' }))

        await waitFor(() => expect(issuesApi.transitionIssue).toHaveBeenCalledWith('DEMO-1', 'IN_PROGRESS'))
        await waitFor(() => expect(issuesApi.getBoard).toHaveBeenCalledTimes(2))
        expect(screen.queryByRole('button', { name: 'Move DEMO-1 to Done' })).not.toBeInTheDocument()
    })

    it('shows the server error when a move fails', async () => {
        vi.mocked(issuesApi.transitionIssue).mockRejectedValue(
            makeAxiosError(409, { message: 'Issue changed. Reload it and try again.' }),
        )
        const ue = renderPage()

        await ue.click(await screen.findByRole('button', { name: 'Move DEMO-1 to In progress' }))

        expect(await screen.findByText('Issue changed. Reload it and try again.')).toBeInTheDocument()
    })

    it('creates an issue', async () => {
        vi.mocked(issuesApi.createIssue).mockResolvedValue(makeIssue({ key: 'DEMO-2' }))
        const ue = renderPage()

        await ue.click(await screen.findByRole('button', { name: 'New issue' }))
        await ue.type(screen.getByLabelText('Title'), '  Add dark mode ')
        await ue.click(screen.getByRole('button', { name: 'Create issue' }))

        await waitFor(() =>
            expect(issuesApi.createIssue).toHaveBeenCalledWith('p1', { title: 'Add dark mode', description: null }),
        )
        await waitFor(() => expect(issuesApi.getBoard).toHaveBeenCalledTimes(2))
    })

    it('is read only for viewers', async () => {
        vi.mocked(issuesApi.getBoard).mockResolvedValue(makeBoard('VIEWER'))
        renderPage()

        expect(await screen.findByText('You have read-only access to this project.')).toBeInTheDocument()
        expect(screen.queryByRole('button', { name: 'New issue' })).not.toBeInTheDocument()
        expect(screen.queryByRole('button', { name: /Move DEMO-1/ })).not.toBeInTheDocument()
    })

    it('says when the project does not exist', async () => {
        vi.mocked(issuesApi.getBoard).mockRejectedValue(makeAxiosError(404, { message: 'Project not found' }))
        renderPage()

        expect(await screen.findByRole('heading', { name: 'Project not found' })).toBeInTheDocument()
    })

    it('reloads when someone else changes the board', async () => {
        renderPage()
        await screen.findByRole('region', { name: 'To do' })
        expect(FakeWebSocket.last.url).toMatch(/\/api\/v1\/projects\/p1\/board\/live$/)

        act(() => FakeWebSocket.last.open())
        expect(screen.getByRole('status')).toHaveTextContent('Live')
        vi.mocked(issuesApi.getBoard).mockResolvedValue(makeBoard('MEMBER', [makeIssue({ status: 'DONE' })]))
        act(() => FakeWebSocket.last.send({ projectId: 'p1', issueKey: 'DEMO-1', type: 'TRANSITIONED', actorId: 'u2' }))

        const done = screen.getByRole('region', { name: 'Done' })
        expect(await within(done).findByText('DEMO-1')).toBeInTheDocument()
        expect(issuesApi.getBoard).toHaveBeenCalledTimes(2)
    })
})
