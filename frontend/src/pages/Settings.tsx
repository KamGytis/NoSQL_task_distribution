import { useState } from 'react'
import { getErrorMessage } from '../api/errors'
import { downloadUserData } from '../api/users'
import { formatDate } from '../util/dates'
import { useAuth } from '../auth/useAuth'

const ARCHIVE_NAME = 'user-data.zip'

const ARCHIVE_CONTENTS = [
    'Your profile',
    'Projects you are a member of',
    'Issues you reported or are assigned to',
    'Your comments and time logs',
    'Your saved filters, notifications and invitations',
    'Changes you made to issues',
]

function saveFile(blob: Blob, name: string) {
    const url = URL.createObjectURL(blob)
    const link = document.createElement('a')
    link.href = url
    link.download = name
    document.body.appendChild(link)
    link.click()
    link.remove()
    URL.revokeObjectURL(url)
}

export default function Settings() {
    const { user } = useAuth()
    const [downloading, setDownloading] = useState(false)
    const [error, setError] = useState('')
    const [done, setDone] = useState(false)

    if (!user) return null

    async function onDownload() {
        setError('')
        setDone(false)
        setDownloading(true)
        try {
            saveFile(await downloadUserData(), ARCHIVE_NAME)
            setDone(true)
        } catch (err) {
            setError(getErrorMessage(err))
        } finally {
            setDownloading(false)
        }
    }

    return (
        <div className="stack-lg">
            <h1>Settings</h1>

            <section className="panel" aria-label="Profile">
                <h2>Profile</h2>
                <dl className="profile">
                    <dt>Name</dt>
                    <dd>
                        {user.firstName} {user.lastName}
                    </dd>
                    <dt>Email</dt>
                    <dd>{user.email}</dd>
                    <dt>Date of birth</dt>
                    <dd>{user.dateOfBirth ? formatDate(user.dateOfBirth) : 'Not set'}</dd>
                    <dt>Member since</dt>
                    <dd>{new Date(user.createdAt).toLocaleDateString(undefined, { dateStyle: 'long' })}</dd>
                </dl>
            </section>

            <section className="panel stack" aria-label="Your data">
                <h2>Your data</h2>
                <p className="hint">
                    Download a copy of everything the tracker stores about you, as JSON files in a ZIP archive:
                </p>
                <ul className="archive-contents">
                    {ARCHIVE_CONTENTS.map((item) => (
                        <li key={item}>{item}</li>
                    ))}
                </ul>
                <p className="hint">Your password and login sessions are never included.</p>
                {error && <p className="error">{error}</p>}
                {done && <p className="success">Download started: {ARCHIVE_NAME}</p>}
                <div className="actions">
                    <button type="button" disabled={downloading} onClick={() => void onDownload()}>
                        {downloading ? 'Preparing archive...' : 'Download my data'}
                    </button>
                </div>
            </section>
        </div>
    )
}
