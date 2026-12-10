import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import * as projectsApi from '../api/projects'
import * as searchApi from '../api/search'
import { makeAxiosError } from '../test/axiosError'
import { makeIssue, makeProject } from '../test/fixtures'
import Search from './Search'

vi.mock('../api/projects')
vi.mock('../api/search', async (importOriginal) => ({
    ...(await importOriginal<typeof import('../api/search')>()),
    searchIssues: vi.fn(),
    suggestIssues: vi.fn(),
}))

function renderPage(url = '/projects/p1/search') {
    render(
        <MemoryRouter initialEntries={[url]}>
            <Routes>
                <Route path="/projects/:id/search" element={<Search />} />
            </Routes>
        </MemoryRouter>,
    )
    return userEvent.setup()
}

const manyIssues = Array.from({ length: 20 }, (_, i) =>
    makeIssue({ id: `is${i}`, key: `DEMO-${i + 1}`, title: `Login issue ${i + 1}` }),
)

describe('Search page', () => {
    beforeEach(() => {
        vi.resetAllMocks()
        vi.mocked(projectsApi.getProject).mockResolvedValue(makeProject('MEMBER'))
        vi.mocked(searchApi.searchIssues).mockResolvedValue([makeIssue()])
        vi.mocked(searchApi.suggestIssues).mockResolvedValue([])
    })

    it('searches and lists matching issues with links', async () => {
        const ue = renderPage()

        await ue.type(screen.getByLabelText('Search issues'), 'login')
        await ue.click(screen.getByRole('button', { name: 'Search' }))

        const results = await screen.findByRole('region', { name: 'Results' })
        expect(within(results).getByRole('link', { name: 'Fix the login page' })).toHaveAttribute(
            'href',
            '/issues/DEMO-1',
        )
        expect(within(results).getByText('To do')).toBeInTheDocument()
        expect(searchApi.searchIssues).toHaveBeenCalledWith('p1', 'login', 0)
    })

    it('runs the search from the address so results can be shared', async () => {
        renderPage('/projects/p1/search?q=login')

        expect(await screen.findByText('Fix the login page')).toBeInTheDocument()
        expect(screen.getByLabelText('Search issues')).toHaveValue('login')
    })

    it('needs at least two characters', async () => {
        const ue = renderPage()

        await ue.type(screen.getByLabelText('Search issues'), 'a')
        await ue.click(screen.getByRole('button', { name: 'Search' }))

        expect(await screen.findByText('Type at least 2 characters')).toBeInTheDocument()
        expect(searchApi.searchIssues).not.toHaveBeenCalled()
    })

    it('says when nothing matches', async () => {
        vi.mocked(searchApi.searchIssues).mockResolvedValue([])
        renderPage('/projects/p1/search?q=zzz')

        expect(await screen.findByText('No issues match "zzz"')).toBeInTheDocument()
    })

    it('pages through results', async () => {
        vi.mocked(searchApi.searchIssues).mockImplementation(async (_p, _q, page) =>
            page === 0 ? manyIssues : [makeIssue({ id: 'last', key: 'DEMO-21', title: 'Last one' })],
        )
        const ue = renderPage('/projects/p1/search?q=login')

        await screen.findByText('Login issue 1')
        await ue.click(screen.getByRole('button', { name: 'Next' }))

        expect(await screen.findByText('Last one')).toBeInTheDocument()
        expect(searchApi.searchIssues).toHaveBeenLastCalledWith('p1', 'login', 1)
        expect(screen.getByText('Page 2')).toBeInTheDocument()
        expect(screen.getByRole('button', { name: 'Next' })).toBeDisabled()

        await ue.click(screen.getByRole('button', { name: 'Previous' }))
        expect(await screen.findByText('Login issue 1')).toBeInTheDocument()
    })

    it('suggests issues while typing', async () => {
        vi.mocked(searchApi.suggestIssues).mockResolvedValue([{ key: 'DEMO-7', title: 'Login timeout' }])
        const ue = renderPage()

        await ue.type(screen.getByLabelText('Search issues'), 'log')

        const list = await screen.findByRole('list', { name: 'Suggestions' })
        expect(within(list).getByRole('link', { name: /Login timeout/ })).toHaveAttribute('href', '/issues/DEMO-7')
        await waitFor(() => expect(searchApi.suggestIssues).toHaveBeenCalledWith('p1', 'log'))
        expect(searchApi.suggestIssues).toHaveBeenCalledTimes(1)

        await ue.keyboard('{Escape}')
        expect(screen.queryByRole('list', { name: 'Suggestions' })).not.toBeInTheDocument()
    })

    it('shows the server error', async () => {
        vi.mocked(searchApi.searchIssues).mockRejectedValue(
            makeAxiosError(400, { message: 'Query must contain between 2 and 200 characters' }),
        )
        renderPage('/projects/p1/search?q=xx')

        expect(await screen.findByText('Query must contain between 2 and 200 characters')).toBeInTheDocument()
    })
})
