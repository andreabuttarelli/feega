import test from 'node:test'
import assert from 'node:assert/strict'
import { openLink } from './transport.js'

function fakeWindow() {
  const handlers = new Map()
  return {
    addEventListener: (type, fn) => handlers.set(type, [...(handlers.get(type) ?? []), fn]),
    removeEventListener: (type, fn) => handlers.set(type, (handlers.get(type) ?? []).filter((one) => one !== fn)),
    post: (data) => (handlers.get('message') ?? []).forEach((fn) => fn({ data }))
  }
}

function fakeVscode() {
  let state = null
  const posted = []
  return {
    posted,
    api: () => ({ postMessage: (message) => posted.push(message), getState: () => state, setState: (next) => { state = next } })
  }
}

test('the vscode transport posts host messages and hears view messages', async () => {
  const win = fakeWindow()
  const { api, posted } = fakeVscode()
  const heard = []
  let opened = 0
  const link = openLink({ window: win, acquireVsCodeApi: api, onOpen: () => opened++, onMessage: (message) => heard.push(message) })

  await Promise.resolve()
  await Promise.resolve()
  assert.equal(opened, 1)
  assert.equal(link.kind, 'vscode')

  link.send({ kind: 'ready' })
  assert.deepEqual(posted, [{ kind: 'ready' }])

  win.post({ kind: 'app', url: 'http://127.0.0.1:4321', project: 'fixture' })
  win.post({ type: 'feega:inspect', id: 1 })
  assert.deepEqual(heard, [{ kind: 'app', url: 'http://127.0.0.1:4321', project: 'fixture' }])
})

test('the vscode transport keeps state through the editor api', () => {
  const { api } = fakeVscode()
  const link = openLink({ window: fakeWindow(), acquireVsCodeApi: api, onOpen: () => {}, onMessage: () => {} })

  assert.equal(link.state.read(), null)
  link.state.write({ state: '{"draft":"hi"}' })
  assert.deepEqual(link.state.read(), { state: '{"draft":"hi"}' })
})

test('the websocket transport connects, sends json and hears json', async () => {
  const sockets = []
  class FakeSocket {
    static OPEN = 1
    constructor(url) {
      this.url = url
      this.readyState = 0
      this.sent = []
      this.listeners = new Map()
      sockets.push(this)
    }
    addEventListener(type, fn) { this.listeners.set(type, [...(this.listeners.get(type) ?? []), fn]) }
    send(data) { this.sent.push(data) }
    close() { this.readyState = 3; this.emit('close', { code: 1000 }) }
    emit(type, event) { for (const fn of this.listeners.get(type) ?? []) fn(event) }
  }

  const heard = []
  let opened = 0
  let closed = 0
  const link = openLink({
    window: { addEventListener: () => {}, removeEventListener: () => {} },
    acquireVsCodeApi: undefined,
    WebSocket: FakeSocket,
    location: { protocol: 'http:', host: '127.0.0.1:4790' },
    setTimeout: () => 1,
    clearTimeout: () => {},
    onOpen: () => opened++,
    onMessage: (message) => heard.push(message),
    onClose: () => closed++
  })

  assert.equal(link.kind, 'socket')
  assert.equal(sockets.length, 1)
  assert.equal(sockets[0].url, 'ws://127.0.0.1:4790/feega-host')

  sockets[0].readyState = 1
  sockets[0].emit('open', {})
  assert.equal(opened, 1)
  link.send({ kind: 'ready' })
  assert.deepEqual(sockets[0].sent, ['{"kind":"ready"}'])

  sockets[0].emit('message', { data: '{"kind":"app","url":"http://localhost:4321"}' })
  assert.deepEqual(heard, [{ kind: 'app', url: 'http://localhost:4321' }])

  sockets[0].readiness = 3
  sockets[0].emit('close', { code: 4004 })
  assert.equal(closed, 1)
  assert.equal(sockets.length, 1)
  assert.equal(link.ended, true)
})

test('the websocket transport reconnects after a lost host', () => {
  const sockets = []
  class FakeSocket {
    static OPEN = 1
    constructor(url) { this.url = url; this.readyState = 0; this.listeners = new Map(); sockets.push(this) }
    addEventListener(type, fn) { this.listeners.set(type, [...(this.listeners.get(type) ?? []), fn]) }
    send() {}
    close() {}
    emit(type, event) { for (const fn of this.listeners.get(type) ?? []) fn(event) }
  }
  const timers = []
  const closed = []
  const link = openLink({
    window: { addEventListener: () => {}, removeEventListener: () => {} },
    acquireVsCodeApi: undefined,
    WebSocket: FakeSocket,
    location: { protocol: 'http:', host: '127.0.0.1:4790' },
    setTimeout: (fn, ms) => (timers.push({ fn, ms }), timers.length),
    clearTimeout: () => {},
    onOpen: () => {},
    onMessage: () => {},
    onClose: (event) => closed.push(event.code)
  })

  sockets[0].emit('close', { code: 1006 })
  assert.deepEqual(closed, [1006])
  const retry = timers.pop()
  assert.ok(retry.ms <= 1000)
  retry.fn()
  assert.equal(sockets.length, 2)
  assert.equal(link.ended, false)
})
