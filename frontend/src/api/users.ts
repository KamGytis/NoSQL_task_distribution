import axios from 'axios'
import { api } from './client'

/**
 * Downloads the current user's data archive as a ZIP. A failed download arrives as a Blob too,
 * so its JSON body is read back into the error, where getErrorMessage can find the message.
 */
export async function downloadUserData(): Promise<Blob> {
    try {
        const response = await api.get<Blob>('/users/me/export', { responseType: 'blob' })
        return response.data
    } catch (err) {
        if (axios.isAxiosError(err) && err.response?.data instanceof Blob) {
            try {
                err.response.data = JSON.parse(await err.response.data.text())
            } catch {
                err.response.data = {}
            }
        }
        throw err
    }
}
