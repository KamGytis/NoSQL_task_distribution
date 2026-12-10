// Dates of birth travel as plain ISO dates ("2000-05-14"). They are read as local dates:
// new Date("2000-05-14") would be UTC midnight and can show as the day before.

function pad(n: number) {
    return String(n).padStart(2, '0')
}

/** Today's date as YYYY-MM-DD in the user's time zone. */
export function todayIso(now = new Date()) {
    return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`
}

/** "2000-05-14" as a long local date, e.g. "May 14, 2000". */
export function formatDate(iso: string, locale?: string) {
    const [year, month, day] = iso.split('-').map(Number)
    return new Date(year, month - 1, day).toLocaleDateString(locale, { dateStyle: 'long' })
}
