import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import * as usersApi from '../api/users'
import { AuthContext } from '../auth/AuthContext'
import type { AuthContextValue } from '../auth/AuthContext'
import { makeAxiosError } from '../test/axiosError'
import { jonas } from '../test/fixtures'
import { formatDate } from '../util/dates'
import Settings from './Settings'

vi.mock('../api/users')

function renderPage(user = jonas) {
    const auth: AuthContextValue = {
        user,
        loading: false,
        login: vi.fn(),
        register: vi.fn(),
        logout: vi.fn(),
    }
    render(
        <AuthContext.Provider value={auth}>
            <Settings />
        </AuthContext.Provider>,
    )
    return userEvent.setup()
}

describe('Settings page', () => {
    let click: ReturnType<typeof vi.spyOn>

    beforeEach(() => {
        vi.resetAllMocks()
        URL.createObjectURL = vi.fn(() => 'blob:archive')
        URL.revokeObjectURL = vi.fn()
        click = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {})
    })

    afterEach(() => click.mockRestore())

    it('shows the profile', () => {
        renderPage()

        const profile = screen.getByRole('region', { name: 'Profile' })
        expect(within(profile).getByText('Jonas Jonaitis')).toBeInTheDocument()
        expect(within(profile).getByText('jonas@test.lt')).toBeInTheDocument()
        expect(within(profile).getByText(formatDate('2000-05-14'))).toBeInTheDocument()
    })

    it('says when an older account has no date of birth', () => {
        renderPage({ ...jonas, dateOfBirth: null })

        const profile = screen.getByRole('region', { name: 'Profile' })
        expect(within(profile).getByText('Not set')).toBeInTheDocument()
    })

    it('downloads the data archive as user-data.zip', async () => {
        const blob = new Blob(['zip'], { type: 'application/zip' })
        vi.mocked(usersApi.downloadUserData).mockResolvedValue(blob)
        const ue = renderPage()

        await ue.click(screen.getByRole('button', { name: 'Download my data' }))

        expect(await screen.findByText('Download started: user-data.zip')).toBeInTheDocument()
        expect(URL.createObjectURL).toHaveBeenCalledWith(blob)
        expect(click).toHaveBeenCalledTimes(1)
        const link = click.mock.contexts[0] as HTMLAnchorElement
        expect(link.download).toBe('user-data.zip')
        expect(link.href).toBe('blob:archive')
        expect(URL.revokeObjectURL).toHaveBeenCalledWith('blob:archive')
    })

    it('disables the button while the archive is prepared', async () => {
        let finish: (b: Blob) => void = () => {}
        vi.mocked(usersApi.downloadUserData).mockReturnValue(new Promise((resolve) => (finish = resolve)))
        const ue = renderPage()

        await ue.click(screen.getByRole('button', { name: 'Download my data' }))

        expect(screen.getByRole('button', { name: 'Preparing archive...' })).toBeDisabled()
        finish(new Blob())
        await waitFor(() => expect(screen.getByRole('button', { name: 'Download my data' })).toBeEnabled())
    })

    it('shows the error when the export fails', async () => {
        vi.mocked(usersApi.downloadUserData).mockRejectedValue(
            makeAxiosError(503, { message: 'Data export is temporarily unavailable' }),
        )
        const ue = renderPage()

        await ue.click(screen.getByRole('button', { name: 'Download my data' }))

        expect(await screen.findByText('Data export is temporarily unavailable')).toBeInTheDocument()
        expect(click).not.toHaveBeenCalled()
    })
})
