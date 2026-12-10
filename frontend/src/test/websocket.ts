/** A stand-in for the browser WebSocket that tests drive by hand. */
export class FakeWebSocket {
    static instances: FakeWebSocket[] = []
    onopen: (() => void) | null = null
    onmessage: ((message: { data: string }) => void) | null = null
    onclose: (() => void) | null = null
    closed = false
    url: string

    constructor(url: string) {
        this.url = url
        FakeWebSocket.instances.push(this)
    }

    static get last() {
        return FakeWebSocket.instances[FakeWebSocket.instances.length - 1]
    }

    open() {
        this.onopen?.()
    }

    send(event: object) {
        this.onmessage?.({ data: JSON.stringify(event) })
    }

    drop() {
        this.onclose?.()
    }

    close() {
        this.closed = true
    }
}
