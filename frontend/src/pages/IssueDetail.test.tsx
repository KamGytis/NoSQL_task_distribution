import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import * as issuesApi from '../api/issues'
import * as projectsApi from '../api/projects'
import { makeAxiosError } from '../test/axiosError'
import { makeComment, makeHistoryEntry, makeIssue, makeProject } from '../test/fixtures'
import IssueDetail from './IssueDetail'

vi.mock('../api/issues')
vi.mock('../api/projects')

function renderPage() {
    render(
        <MemoryRouter initialEntries={['/issues/DEMO-1']}>
            <Routes>
                <Route path="/issues/:key" element={<IssueDetail />} />
                <Route path="/projects/:id/board" element={<h1>Board page</h1>} />
            </Routes>
        </MemoryRouter>,
    )
    return userEvent.setup()
}

describe('Issue detail page', () => {
    beforeEach(() => {
        vi.resetAllMocks()
        vi.mocked(issuesApi.getIssue).mockResolvedValue(makeIssue({ assigneeId: 'u2' }))
        vi.mocked(projectsApi.getProject).mockResolvedValue(makeProject('ADMIN'))
        vi.mocked(issuesApi.listComments).mockResolvedValue([makeComment()])
        vi.mocked(issuesApi.getIssueHistory).mockResolvedValue([
            makeHistoryEntry(),
            makeHistoryEntry({ id: 'h0', action: 'CREATED', changes: [] }),
        ])
    })

    it('shows the issue with its details, comments and history', async () => {
        renderPage()

        expect(await screen.findByRole('heading', { name: 'Fix the login page' })).toBeInTheDocument()
        expect(screen.getByText('It breaks on mobile')).toBeInTheDocument()
        expect(screen.getByLabelText('Assignee')).toHaveDisplayValue('Bob Builder')
        expect(screen.getByText('Alice Admin', { selector: 'dd' })).toBeInTheDocument()

        const comments = screen.getByRole('region', { name: 'Comments' })
        expect(within(comments).getByText('I can reproduce this')).toBeInTheDocument()

        const history = screen.getByRole('region', { name: 'History' })
        expect(within(history).getByText('status: To do → In progress')).toBeInTheDocument()
        expect(within(history).getByText(/created the issue/)).toBeInTheDocument()
    })

    it('edits the title and description', async () => {
        vi.mocked(issuesApi.updateIssue).mockResolvedValue(makeIssue({ title: 'New title' }))
        const ue = renderPage()

        await ue.click(await screen.findByRole('button', { name: 'Edit issue' }))
        await ue.clear(screen.getByLabelText('Title'))
        await ue.type(screen.getByLabelText('Title'), 'New title')
        await ue.clear(screen.getByLabelText('Description'))
        await ue.click(screen.getByRole('button', { name: 'Save' }))

        await waitFor(() =>
            expect(issuesApi.updateIssue).toHaveBeenCalledWith('DEMO-1', { title: 'New title', description: null }),
        )
        await waitFor(() => expect(screen.queryByLabelText('Title')).not.toBeInTheDocument())
    })

    it('changes the status along allowed transitions', async () => {
        vi.mocked(issuesApi.transitionIssue).mockResolvedValue(makeIssue({ status: 'IN_PROGRESS' }))
        const ue = renderPage()

        await ue.click(await screen.findByRole('button', { name: '→ In progress' }))

        await waitFor(() => expect(issuesApi.transitionIssue).toHaveBeenCalledWith('DEMO-1', 'IN_PROGRESS'))
        expect(screen.queryByRole('button', { name: '→ Done' })).not.toBeInTheDocument()
    })

    it('assigns and unassigns', async () => {
        vi.mocked(issuesApi.assignIssue).mockResolvedValue(makeIssue({ assigneeId: 'u1' }))
        vi.mocked(issuesApi.unassignIssue).mockResolvedValue(makeIssue())
        const ue = renderPage()

        await ue.selectOptions(await screen.findByLabelText('Assignee'), 'Alice Admin')
        await waitFor(() => expect(issuesApi.assignIssue).toHaveBeenCalledWith('DEMO-1', 'u1'))

        await ue.selectOptions(screen.getByLabelText('Assignee'), 'Unassigned')
        await waitFor(() => expect(issuesApi.unassignIssue).toHaveBeenCalledWith('DEMO-1'))
    })

    it('adds a comment and reloads comments and history', async () => {
        vi.mocked(issuesApi.addComment).mockResolvedValue(makeComment({ id: 'c2' }))
        const ue = renderPage()

        await ue.type(await screen.findByLabelText('Add a comment'), 'Looks good @bob@test.lt')
        await ue.click(screen.getByRole('button', { name: 'Comment' }))

        await waitFor(() => expect(issuesApi.addComment).toHaveBeenCalledWith('DEMO-1', 'Looks good @bob@test.lt'))
        await waitFor(() => expect(screen.getByLabelText('Add a comment')).toHaveValue(''))
        expect(issuesApi.listComments).toHaveBeenCalledTimes(2)
        expect(issuesApi.getIssueHistory).toHaveBeenCalledTimes(2)
    })

    it('edits and deletes a comment', async () => {
        vi.spyOn(window, 'confirm').mockReturnValue(true)
        vi.mocked(issuesApi.updateComment).mockResolvedValue(makeComment({ text: 'Fixed it' }))
        vi.mocked(issuesApi.deleteComment).mockResolvedValue({} as never)
        const ue = renderPage()

        const comments = await screen.findByRole('region', { name: 'Comments' })
        await ue.click(await within(comments).findByRole('button', { name: 'Edit' }))
        await ue.clear(screen.getByLabelText('Edit comment'))
        await ue.type(screen.getByLabelText('Edit comment'), 'Fixed it')
        await ue.click(within(comments).getByRole('button', { name: 'Save' }))
        await waitFor(() => expect(issuesApi.updateComment).toHaveBeenCalledWith('c1', 'Fixed it'))

        await ue.click(await within(comments).findByRole('button', { name: 'Delete' }))
        await waitFor(() => expect(issuesApi.deleteComment).toHaveBeenCalledWith('c1'))
    })

    it('shows the error when a comment cannot be added', async () => {
        vi.mocked(issuesApi.addComment).mockRejectedValue(makeAxiosError(403, { message: 'Access denied' }))
        const ue = renderPage()

        await ue.type(await screen.findByLabelText('Add a comment'), 'Hello')
        await ue.click(screen.getByRole('button', { name: 'Comment' }))

        expect(await screen.findByText('Access denied')).toBeInTheDocument()
        expect(screen.getByLabelText('Add a comment')).toHaveValue('Hello')
    })

    it('lets an admin delete the issue and returns to the board', async () => {
        vi.spyOn(window, 'confirm').mockReturnValue(true)
        vi.mocked(issuesApi.deleteIssue).mockResolvedValue({} as never)
        const ue = renderPage()

        await ue.click(await screen.findByRole('button', { name: 'Delete issue' }))

        await waitFor(() => expect(issuesApi.deleteIssue).toHaveBeenCalledWith('DEMO-1'))
        expect(await screen.findByRole('heading', { name: 'Board page' })).toBeInTheDocument()
    })

    it('is read only for viewers', async () => {
        vi.mocked(projectsApi.getProject).mockResolvedValue(makeProject('VIEWER'))
        vi.mocked(issuesApi.listComments).mockResolvedValue([makeComment({ canEdit: false, canDelete: false })])
        renderPage()

        await screen.findByRole('heading', { name: 'Fix the login page' })
        expect(screen.getByText('Bob Builder', { selector: 'dd' })).toBeInTheDocument()
        expect(screen.queryByRole('button', { name: /Edit/ })).not.toBeInTheDocument()
        expect(screen.queryByLabelText('Add a comment')).not.toBeInTheDocument()
        expect(screen.queryByRole('button', { name: 'Delete issue' })).not.toBeInTheDocument()
        expect(screen.queryByRole('button', { name: /→/ })).not.toBeInTheDocument()
    })

    it('says when the issue does not exist', async () => {
        vi.mocked(issuesApi.getIssue).mockRejectedValue(makeAxiosError(404, { message: 'Issue not found' }))
        renderPage()

        expect(await screen.findByRole('heading', { name: 'Issue not found' })).toBeInTheDocument()
    })
})
