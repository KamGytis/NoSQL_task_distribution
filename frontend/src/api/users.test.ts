import { beforeEach, describe, expect, it, vi } from 'vitest'
import { makeAxiosError } from '../test/axiosError'
import { api } from './client'
import { getErrorMessage } from './errors'
import { downloadUserData } from './users'

describe('downloadUserData', () => {
    beforeEach(() => vi.restoreAllMocks())

    it('asks for the archive as a blob', async () => {
        const blob = new Blob(['zip'])
        const get = vi.spyOn(api, 'get').mockResolvedValue({ data: blob })

        await expect(downloadUserData()).resolves.toBe(blob)
        expect(get).toHaveBeenCalledWith('/users/me/export', { responseType: 'blob' })
    })

    it('reads the error message out of a blob error body', async () => {
        const body = new Blob([JSON.stringify({ message: 'Data export is temporarily unavailable' })])
        vi.spyOn(api, 'get').mockRejectedValue(makeAxiosError(503, body))

        const err = await downloadUserData().catch((e: unknown) => e)
        expect(getErrorMessage(err)).toBe('Data export is temporarily unavailable')
    })

    it('falls back to the status when the error body is not JSON', async () => {
        vi.spyOn(api, 'get').mockRejectedValue(makeAxiosError(500, new Blob(['<html>'])))

        const err = await downloadUserData().catch((e: unknown) => e)
        expect(getErrorMessage(err)).toBe('Request failed (500)')
    })
})
