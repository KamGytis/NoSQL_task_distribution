import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import * as projectsApi from '../api/projects'
import * as reportsApi from '../api/reports'
import { lastDays } from '../reports/helpers'
import { makeAxiosError } from '../test/axiosError'
import { makeProject } from '../test/fixtures'
import Reports from './Reports'

vi.mock('../api/projects')
vi.mock('../api/reports')

function renderPage() {
    render(
        <MemoryRouter initialEntries={['/projects/p1/reports']}>
            <Routes>
                <Route path="/projects/:id/reports" element={<Reports />} />
            </Routes>
        </MemoryRouter>,
    )
    return userEvent.setup()
}

describe('Reports page', () => {
    const range = lastDays(30)

    beforeEach(() => {
        vi.resetAllMocks()
        vi.mocked(projectsApi.getProject).mockResolvedValue(makeProject('VIEWER'))
        vi.mocked(reportsApi.getEventCounts).mockResolvedValue([
            { eventType: 'ISSUE_CREATED', count: 5 },
            { eventType: 'ISSUE_TRANSITIONED', count: 3 },
        ])
        vi.mocked(reportsApi.getDailyActivity).mockResolvedValue([
            { day: range.to, eventType: 'ISSUE_CREATED', count: 5 },
            { day: range.to, eventType: 'ISSUE_TRANSITIONED', count: 3 },
        ])
    })

    it('loads the last 30 days and shows totals per event type', async () => {
        renderPage()

        const totals = await screen.findByRole('region', { name: 'Totals' })
        expect(within(totals).getByText('All events').nextSibling).toHaveTextContent('8')
        expect(within(totals).getByText('Created').nextSibling).toHaveTextContent('5')
        expect(within(totals).getByText('Status changed').nextSibling).toHaveTextContent('3')
        expect(within(totals).getByText('Deleted').nextSibling).toHaveTextContent('0')
        expect(reportsApi.getEventCounts).toHaveBeenCalledWith('p1', range)
        expect(reportsApi.getDailyActivity).toHaveBeenCalledWith('p1', range)
    })

    it('draws the daily chart with a legend and a table view', async () => {
        const ue = renderPage()

        expect(await screen.findByRole('img', { name: 'Events per day, stacked by type' })).toBeInTheDocument()
        const legend = screen.getByRole('list', { name: 'Legend' })
        expect(within(legend).getAllByRole('listitem').map((li) => li.textContent)).toEqual(['Created', 'Status changed'])

        await ue.click(screen.getByText('Show as table'))
        const table = screen.getByRole('table')
        expect(within(table).getAllByRole('row')).toHaveLength(2)
        expect(within(table).getAllByRole('cell').map((c) => c.textContent).slice(1)).toEqual(['5', '3', '8'])
    })

    it('shows a tooltip for the hovered day', async () => {
        renderPage()

        const days = await screen.findAllByLabelText(/events$/)
        fireEvent.mouseEnter(days[days.length - 1])

        const tooltip = screen.getByRole('status')
        expect(within(tooltip).getByText('Created').nextSibling).toHaveTextContent('5')
        expect(within(tooltip).getByText('Total').nextSibling).toHaveTextContent('8')
    })

    it('reloads for a preset range', async () => {
        const ue = renderPage()
        await screen.findByRole('region', { name: 'Totals' })

        await ue.click(screen.getByRole('button', { name: 'Last 7 days' }))

        await waitFor(() => expect(reportsApi.getEventCounts).toHaveBeenLastCalledWith('p1', lastDays(7)))
    })

    it('rejects a range that ends before it starts', async () => {
        renderPage()
        await screen.findByRole('region', { name: 'Totals' })

        fireEvent.change(screen.getByLabelText('To'), { target: { value: '2000-01-01' } })

        expect(screen.getByText('The end date must be on or after the start date')).toBeInTheDocument()
        expect(reportsApi.getEventCounts).toHaveBeenCalledTimes(1)
    })

    it('says when there was no activity', async () => {
        vi.mocked(reportsApi.getEventCounts).mockResolvedValue([])
        vi.mocked(reportsApi.getDailyActivity).mockResolvedValue([])
        renderPage()

        expect(await screen.findByText('No activity in this period')).toBeInTheDocument()
    })

    it('shows the error when reports are unavailable', async () => {
        vi.mocked(reportsApi.getEventCounts).mockRejectedValue(
            makeAxiosError(503, { message: 'Reports are temporarily unavailable' }),
        )
        renderPage()

        expect(await screen.findByText('Reports are temporarily unavailable')).toBeInTheDocument()
    })
})
