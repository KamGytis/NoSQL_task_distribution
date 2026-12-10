import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import * as projectsApi from '../api/projects'
import * as sprintsApi from '../api/sprints'
import { makeAxiosError } from '../test/axiosError'
import { makeIssue, makeProject, makeSprint } from '../test/fixtures'
import Backlog from './Backlog'

vi.mock('../api/projects')
vi.mock('../api/sprints')

const active = makeSprint({ id: 's1', name: 'Sprint 1', status: 'ACTIVE', startedAt: '2026-01-05T00:00:00Z' })
const planned = makeSprint({ id: 's2', name: 'Sprint 2', createdAt: '2026-01-06T00:00:00Z' })
const done = makeSprint({ id: 's0', name: 'Sprint 0', status: 'COMPLETED', completedAt: '2026-01-04T00:00:00Z' })
const inSprint = makeIssue({ id: 'a', key: 'DEMO-1', title: 'Sprint work', sprintId: 's1', status: 'IN_PROGRESS' })
const inBacklog = makeIssue({ id: 'b', key: 'DEMO-2', title: 'Later work' })

function renderPage() {
    render(
        <MemoryRouter initialEntries={['/projects/p1/backlog']}>
            <Routes>
                <Route path="/projects/:id/backlog" element={<Backlog />} />
            </Routes>
        </MemoryRouter>,
    )
    return userEvent.setup()
}

describe('Backlog page', () => {
    beforeEach(() => {
        vi.resetAllMocks()
        vi.mocked(projectsApi.getProject).mockResolvedValue(makeProject('ADMIN'))
        vi.mocked(sprintsApi.listSprints).mockResolvedValue([planned, done, active])
        vi.mocked(sprintsApi.getBacklog).mockResolvedValue([inBacklog])
        vi.mocked(sprintsApi.getSprintIssues).mockImplementation(async (sprintId) =>
            sprintId === 's1' ? [inSprint] : [],
        )
    })

    it('shows the active sprint first, then planned sprints, the backlog and completed sprints', async () => {
        renderPage()

        const sprint1 = await screen.findByRole('region', { name: 'Sprint 1' })
        expect(within(sprint1).getByText('Sprint work')).toBeInTheDocument()
        expect(within(sprint1).getByText('In progress')).toBeInTheDocument()
        expect(within(screen.getByRole('region', { name: 'Sprint 2' })).getByText('No issues')).toBeInTheDocument()
        expect(within(screen.getByRole('region', { name: 'Backlog' })).getByText('Later work')).toBeInTheDocument()
        expect(screen.getByText(/Sprint 0/)).toBeInTheDocument()

        const headings = screen.getAllByRole('heading', { level: 2 }).map((h) => h.textContent)
        expect(headings.findIndex((h) => h?.startsWith('Sprint 1'))).toBeLessThan(
            headings.findIndex((h) => h?.startsWith('Sprint 2')),
        )
        expect(sprintsApi.getSprintIssues).not.toHaveBeenCalledWith('s0')
    })

    it('moves a backlog issue into a sprint', async () => {
        vi.mocked(sprintsApi.assignToSprint).mockResolvedValue(inBacklog)
        const ue = renderPage()

        await ue.selectOptions(await screen.findByLabelText('Move DEMO-2'), 'Sprint 2')

        await waitFor(() => expect(sprintsApi.assignToSprint).toHaveBeenCalledWith('DEMO-2', 's2'))
        await waitFor(() => expect(sprintsApi.getBacklog).toHaveBeenCalledTimes(2))
    })

    it('moves a sprint issue back to the backlog', async () => {
        vi.mocked(sprintsApi.moveToBacklog).mockResolvedValue(inSprint)
        const ue = renderPage()

        await ue.selectOptions(await screen.findByLabelText('Move DEMO-1'), 'Backlog')

        await waitFor(() => expect(sprintsApi.moveToBacklog).toHaveBeenCalledWith('DEMO-1'))
    })

    it('creates a sprint', async () => {
        vi.mocked(sprintsApi.createSprint).mockResolvedValue(makeSprint({ id: 's3', name: 'Sprint 3' }))
        const ue = renderPage()

        await ue.type(await screen.findByLabelText('New sprint'), ' Sprint 3 ')
        await ue.click(screen.getByRole('button', { name: 'Create sprint' }))

        await waitFor(() => expect(sprintsApi.createSprint).toHaveBeenCalledWith('p1', 'Sprint 3'))
        await waitFor(() => expect(screen.getByLabelText('New sprint')).toHaveValue(''))
    })

    it('does not allow starting a second sprint while one is active', async () => {
        renderPage()

        const sprint2 = await screen.findByRole('region', { name: 'Sprint 2' })
        expect(within(sprint2).getByRole('button', { name: 'Start sprint' })).toBeDisabled()
    })

    it('completes the active sprint after confirmation', async () => {
        vi.spyOn(window, 'confirm').mockReturnValue(true)
        vi.mocked(sprintsApi.completeSprint).mockResolvedValue({ ...active, status: 'COMPLETED' })
        const ue = renderPage()

        await ue.click(await screen.findByRole('button', { name: 'Complete sprint' }))

        expect(window.confirm).toHaveBeenCalledWith('Complete Sprint 1? 1 unfinished issue(s) will stay in it.')
        await waitFor(() => expect(sprintsApi.completeSprint).toHaveBeenCalledWith('s1'))
    })

    it('starts a planned sprint when none is active', async () => {
        vi.mocked(sprintsApi.listSprints).mockResolvedValue([planned])
        vi.mocked(sprintsApi.startSprint).mockResolvedValue({ ...planned, status: 'ACTIVE' })
        const ue = renderPage()

        await ue.click(await screen.findByRole('button', { name: 'Start sprint' }))

        await waitFor(() => expect(sprintsApi.startSprint).toHaveBeenCalledWith('s2'))
    })

    it('shows the server error when an action fails', async () => {
        vi.mocked(sprintsApi.assignToSprint).mockRejectedValue(
            makeAxiosError(409, { message: 'Cannot add an issue to a completed sprint' }),
        )
        const ue = renderPage()

        await ue.selectOptions(await screen.findByLabelText('Move DEMO-2'), 'Sprint 1')

        expect(await screen.findByText('Cannot add an issue to a completed sprint')).toBeInTheDocument()
    })

    it('hides sprint management from members', async () => {
        vi.mocked(projectsApi.getProject).mockResolvedValue(makeProject('MEMBER'))
        renderPage()

        await screen.findByRole('region', { name: 'Sprint 1' })
        expect(screen.queryByLabelText('New sprint')).not.toBeInTheDocument()
        expect(screen.queryByRole('button', { name: 'Complete sprint' })).not.toBeInTheDocument()
        expect(screen.getByLabelText('Move DEMO-2')).toBeInTheDocument()
    })

    it('is read only for viewers', async () => {
        vi.mocked(projectsApi.getProject).mockResolvedValue(makeProject('VIEWER'))
        renderPage()

        await screen.findByRole('region', { name: 'Sprint 1' })
        expect(screen.queryByLabelText('Move DEMO-2')).not.toBeInTheDocument()
        expect(screen.queryByRole('button', { name: 'Start sprint' })).not.toBeInTheDocument()
    })
})
